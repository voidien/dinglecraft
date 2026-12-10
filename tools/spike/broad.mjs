import { penInto } from './rigid.mjs';

/* broad.mjs: ship against ship: the broadphase (pairs) and the narrowphase (contacts); the solve comes next.
   The broadphase: which pairs of ships could touch this frame?
   Each ship gets a world box: its centre of mass plus its radius (the farthest corner) each way, grown by how far it can
   move in dt (its velocity, and its spin times its radius), so a fast ship meets what lies along its path, not only where
   it ends. Sweep and prune on x: the boxes sorted by their low x, each compared only with those starting before it ends.
   The order is kept between calls and re-sorted by insertion, which is nearly linear when ships move a little a frame.
   Two sleeping ships are never a pair; a sleeping ship and an awake one are (the caller wakes the sleeper on contact).
   No allocation a call once the arrays have grown. */

export function broad() { return { box: new Float64Array(0), order: new Int32Array(0), out: new Int32Array(64), n: 0, size: 0 }; }

/* bodies: rigid.mjs bodies. Returns bp, with bp.n pairs in bp.out as (i, j), i < j, indices into bodies. */
export function pairs(bodies, dt = 0, bp = broad()) {
  const N = bodies.length;
  if (bp.size !== N) { bp.box = new Float64Array(N * 6); bp.order = new Int32Array(N); for (let i = 0; i < N; i++) bp.order[i] = i; bp.size = N; }
  const B = bp.box, O = bp.order;
  for (let i = 0; i < N; i++) {
    const b = bodies[i], r = b.sh.radius, s = b.asleep ? 0 : Math.hypot(b.w.x, b.w.y, b.w.z) * r * dt, o = 6 * i;
    const dx = b.asleep ? 0 : b.v.x * dt, dy = b.asleep ? 0 : b.v.y * dt, dz = b.asleep ? 0 : b.v.z * dt;
    B[o] = b.x.x - r - s + Math.min(0, dx); B[o + 1] = b.x.y - r - s + Math.min(0, dy); B[o + 2] = b.x.z - r - s + Math.min(0, dz);
    B[o + 3] = b.x.x + r + s + Math.max(0, dx); B[o + 4] = b.x.y + r + s + Math.max(0, dy); B[o + 5] = b.x.z + r + s + Math.max(0, dz);
  }
  for (let a = 1; a < N; a++) {                                   /* insertion sort by low x: the order from last call */
    const i = O[a], k = B[6 * i]; let c = a - 1;
    while (c >= 0 && B[6 * O[c]] > k) { O[c + 1] = O[c]; c--; }
    O[c + 1] = i;
  }
  let n = 0;
  for (let a = 0; a < N; a++) {
    const i = O[a], oi = 6 * i, hx = B[oi + 3], si = bodies[i].asleep;
    for (let c = a + 1; c < N; c++) {
      const j = O[c], oj = 6 * j;
      if (B[oj] > hx) break;                                        /* sorted: nothing later starts before i ends */
      if (si && bodies[j].asleep) continue;
      if (B[oj + 1] > B[oi + 4] || B[oi + 1] > B[oj + 4] || B[oj + 2] > B[oi + 5] || B[oi + 2] > B[oj + 5]) continue;
      if (2 * n + 2 > bp.out.length) { const g = new Int32Array(bp.out.length * 2); g.set(bp.out); bp.out = g; }
      bp.out[2 * n] = Math.min(i, j); bp.out[2 * n + 1] = Math.max(i, j); n++;
    }
  }
  bp.n = n; return bp;
}

/* a ship's voxels as a dense grid in its own coordinates, built once a shape: solid(i, j, k) for penInto */
function gridOf(sh) {
  if (sh.grid) return sh.grid;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const [i, j, k] of sh.cells) { x0 = Math.min(x0, i); y0 = Math.min(y0, j); z0 = Math.min(z0, k); x1 = Math.max(x1, i); y1 = Math.max(y1, j); z1 = Math.max(z1, k); }
  const nx = x1 - x0 + 1, ny = y1 - y0 + 1, nz = z1 - z0 + 1, g = new Uint8Array(nx * ny * nz);
  for (const [i, j, k] of sh.cells) g[(i - x0) + nx * ((j - y0) + ny * (k - z0))] = 1;
  const solid = (i, j, k) => i >= x0 && i <= x1 && j >= y0 && j <= y1 && k >= z0 && k <= z1 && g[(i - x0) + nx * ((j - y0) + ny * (k - z0))] === 1;
  return (sh.grid = { solid, x0, y0, z0, x1: x1 + 1, y1: y1 + 1, z1: z1 + 1 });
}
const rot = q => { const { w, x, y, z } = q, xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
  return [1 - 2 * (yy + zz), 2 * (xy - wz), 2 * (xz + wy), 2 * (xy + wz), 1 - 2 * (xx + zz), 2 * (yz - wx), 2 * (xz - wy), 2 * (yz + wx), 1 - 2 * (xx + yy)]; };
const PO = new Float64Array(5), PV = new Float64Array(3), OA = new Uint8Array(8), AL = new Int32Array(256);
let ALg = 0;
/* which of the 8 cells around each corner of a shape are solid (bit dx + 2 dy + 4 dz: the cell on the + side of the corner
   along each axis where set) */
export function octOf(sh) {
  if (sh.oct) return sh.oct;
  const G = gridOf(sh), P = sh.P, c = sh.com, oct = new Uint8Array(P.length / 3);
  for (let i = 0; i < P.length; i += 3) {
    const x = Math.round(P[i] + c.x), y = Math.round(P[i + 1] + c.y), z = Math.round(P[i + 2] + c.z); let m = 0;
    for (let o = 0; o < 8; o++) if (G.solid(x - 1 + (o & 1), y - 1 + (o >> 1 & 1), z - 1 + (o >> 2 & 1))) m |= 1 << o;
    oct[i / 3] = m;
  }
  return (sh.oct = oct);
}
/* the corners of a in b's voxels, written to out from n on (stride NS): world point, normal pushing a out of b, depth.
   sign -1 flips the normal (b's corners in a, reported as pushing b away from a). side: this direction's half of a pair's
   memory (pairMem), or null: each corner's last place in b's grid and its last face, so a corner's way out is the face it
   came in by, or the face it held, as on the terrain, not a depth-0 side face when the ships lie on the same grid. */
function cornersIn(a, b, out, n, sign, side) {
  const A = rot(a.q), B = rot(b.q), P = a.sh.P, G = gridOf(b.sh), cb = b.sh.com, rr = (b.sh.radius + 1e-9) ** 2, oct = octOf(a.sh);
  /* a face of b can push a corner of a out only if a's own body lies on the side it pushes toward: a corner on a face of
     b that is flush with a face of a, both facing the same way (two ships on one grid, side by side in one plane), is
     not touching it there, and pushing it out sideways at depth 0 left nothing holding the ship up. OA: per cell around
     the corner, the faces of b it allows (bit = face code) */
  for (let o = 0; o < 8; o++) OA[o] = 0;
  for (let k = 0; k < 3; k++) {   /* b's axis k in a's frame: face 2k+1 pushes along it, face 2k+2 against it */
    const w0 = B[k], w1 = B[3 + k], w2 = B[6 + k];
    const ux = A[0] * w0 + A[3] * w1 + A[6] * w2, uy = A[1] * w0 + A[4] * w1 + A[7] * w2, uz = A[2] * w0 + A[5] * w1 + A[8] * w2;
    for (let o = 0; o < 8; o++) { const d = ((o & 1) - 0.5) * ux + ((o >> 1 & 1) - 0.5) * uy + ((o >> 2 & 1) - 0.5) * uz;
      if (d > 1e-6) OA[o] |= 2 << 2 * k; else if (d < -1e-6) OA[o] |= 4 << 2 * k; }
  }
  const gen = (ALg = (ALg + 1) & 0x7fffff) << 8;   /* AL: per set of cells around a corner, the faces allowed, this call */
  if (side && (!side.p || side.p.length !== P.length)) { side.p = new Float64Array(P.length); side.np = new Float64Array(P.length); side.f = new Uint8Array(P.length / 3); side.nf = new Uint8Array(P.length / 3); side.ok = false; }
  for (let i = 0; i < P.length; i += 3) {
    const lx = P[i], ly = P[i + 1], lz = P[i + 2];
    const wx = a.x.x + A[0] * lx + A[1] * ly + A[2] * lz, wy = a.x.y + A[3] * lx + A[4] * ly + A[5] * lz, wz = a.x.z + A[6] * lx + A[7] * ly + A[8] * lz;
    const dx = wx - b.x.x, dy = wy - b.x.y, dz = wz - b.x.z;
    if (dx * dx + dy * dy + dz * dz > rr && !side) continue;        /* outside b's sphere: no voxel of b there */
    const gx = B[0] * dx + B[3] * dy + B[6] * dz + cb.x, gy = B[1] * dx + B[4] * dy + B[7] * dz + cb.y, gz = B[2] * dx + B[5] * dy + B[8] * dz + cb.z;
    if (side) { side.np[i] = gx; side.np[i + 1] = gy; side.np[i + 2] = gz; side.nf[i / 3] = 0; }
    if (gx < G.x0 || gx >= G.x1 || gy < G.y0 || gy >= G.y1 || gz < G.z0 || gz >= G.z1) continue;
    let prev = null, held = 0;
    if (side && side.ok) { PV[0] = side.p[i]; PV[1] = side.p[i + 1]; PV[2] = side.p[i + 2]; prev = PV; held = side.f[i / 3]; }
    const mk = oct[i / 3]; let allow = AL[mk] - gen;
    if (allow < 0 || allow > 255) { allow = 0; for (let m = mk, o = 0; m; m >>= 1, o++) if (m & 1) allow |= OA[o]; AL[mk] = gen + allow; }
    if (penInto(G.solid, gx, gy, gz, PO, prev, held, allow) !== 1) continue;  /* open, or buried with no way out */
    if (side) side.nf[i / 3] = PO[4];
    const o = n * NS;
    if (o + NS > out.length) return -1;
    out[o] = wx; out[o + 1] = wy; out[o + 2] = wz;
    out[o + 3] = sign * (B[0] * PO[1] + B[1] * PO[2] + B[2] * PO[3]); out[o + 4] = sign * (B[3] * PO[1] + B[4] * PO[2] + B[5] * PO[3]); out[o + 5] = sign * (B[6] * PO[1] + B[7] * PO[2] + B[8] * PO[3]);
    out[o + 6] = PO[0]; out[o + 7] = sign > 0 ? 0 : 1; out[o + 8] = i / 3; n++;
  }
  return n;
}
/* stride of a ship-against-ship contact: point x y z, normal x y z (from b toward a), depth, whose corner it is (0: a's in
   b, 1: b's in a) and that corner's index in its ship's shape (for warm starting, with the pair's memory) */
export const NS = 9;
/* the narrowphase: where ships a and b overlap. Each ship's corners in the other's voxels (in that ship's own grid, the
   way corners meet the terrain), every normal turned to point from b toward a. Returns the count; out grows as needed
   (pass the returned buffer back in).
   mem: the pair's memory (pairMem()), kept by the caller from frame to frame for this pair (a and b in the same order):
   with it, a corner takes the face it entered the other ship by, or held last frame. */
export function pairMem() { return { a: { ok: false }, b: { ok: false } }; }
export function contacts(a, b, out = new Float64Array(64 * NS), mem = null) {
  for (;;) {
    let n = cornersIn(a, b, out, 0, 1, mem && mem.a);
    if (n >= 0) n = cornersIn(b, a, out, n, -1, mem && mem.b);
    if (n >= 0) { if (mem) for (const s of [mem.a, mem.b]) { [s.p, s.np] = [s.np, s.p]; [s.f, s.nf] = [s.nf, s.f]; s.ok = true; } return { n, out }; }
    out = new Float64Array(out.length * 2);
  }
}
