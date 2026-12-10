/* ---- Void Mode ships: the ship physics, broad (src/ships/; tools/spike/ loads these files as its bench) ---- */
const SHP_BROAD = (() => {
  const {penInto} = SHP_RIGID;

  /* sh_broad.js (the bench copy was tools/spike/broad.mjs): ship against ship: the broadphase (pairs) and the narrowphase (contacts); the solve comes next.
     The broadphase: which pairs of ships could touch this frame?
     Each ship gets a world box: its centre of mass plus its radius (the farthest corner) each way, grown by how far it can
     move in dt (its velocity, and its spin times its radius), so a fast ship meets what lies along its path, not only where
     it ends. Sweep and prune on x: the boxes sorted by their low x, each compared only with those starting before it ends.
     The order is kept between calls and re-sorted by insertion, which is nearly linear when ships move a little a frame.
     Two sleeping ships are never a pair; a sleeping ship and an awake one are (the caller wakes the sleeper on contact).
     No allocation a call once the arrays have grown. */

  function broad() { return { box: new Float64Array(0), order: new Int32Array(0), out: new Int32Array(64), n: 0, size: 0 }; }

  /* bodies: rigid.mjs bodies. Returns bp, with bp.n pairs in bp.out as (i, j), i < j, indices into bodies. */
  function pairs(bodies, dt = 0, bp = broad()) {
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
  function octOf(sh) {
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
  /* a shape's ridges: the unit lattice edges with exactly one solid cell of the four around them, where two of the ship's
     faces meet outward. Each is 6 numbers in E: its start (a lattice point, ship cells' space), its axis (0 x, 1 y, 2 z),
     and the signs (-1 or 1) of its way out along the next two axes, from the solid cell toward the edge. at(i, j, k) gives
     the first ridge starting at that lattice point (an index into E / 6, or -1), nx the next one there. */
  function ridgesOf(sh) {
    if (sh.ridges) return sh.ridges;
    const G = gridOf(sh), E = [], p = [0, 0, 0], c = [0, 0, 0];
    for (const [i, j, k] of sh.cells) for (let ax = 0; ax < 3; ax++) {
      const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3;
      for (let s1 = 0; s1 < 2; s1++) for (let s2 = 0; s2 < 2; s2++) {
        p[0] = i; p[1] = j; p[2] = k; p[a1] += s1; p[a2] += s2; let m = 0;
        for (let d1 = -1; d1 < 1; d1++) for (let d2 = -1; d2 < 1; d2++) { c[ax] = p[ax]; c[a1] = p[a1] + d1; c[a2] = p[a2] + d2; if (G.solid(c[0], c[1], c[2])) m++; }
        if (m === 1) E.push(p[0], p[1], p[2], ax, s1 ? 1 : -1, s2 ? 1 : -1);
      }
    }
    const X = G.x1 - G.x0 + 1, Y = G.y1 - G.y0 + 1, Z = G.z1 - G.z0 + 1, head = new Int32Array(X * Y * Z).fill(-1), nx = new Int32Array(E.length / 6);
    for (let r = E.length / 6 - 1; r >= 0; r--) { const l = (E[6 * r] - G.x0) + X * ((E[6 * r + 1] - G.y0) + Y * (E[6 * r + 2] - G.z0)); nx[r] = head[l]; head[l] = r; }
    const at = (i, j, k) => i < G.x0 || i > G.x1 || j < G.y0 || j > G.y1 || k < G.z0 || k > G.z1 ? -1 : head[(i - G.x0) + X * ((j - G.y0) + Y * (k - G.z0))];
    return (sh.ridges = { E: Int32Array.from(E), at, nx });
  }
  /* ridge across ridge: two edges crossing between their corners, which no corner finds (a ridge of a pressing into a
     ridge of b, the two not parallel). For each ridge of a near b, the ridges of b within reach: the closest points of the
     two segments, both strictly inside their segments (a crossing at a corner is the corners' to find), the normal their
     cross product turned out of b's ridge, a's ridge pointing into b, the depth (how far a's point lies inside b's ridge
     along the normal) between 0 and RIDGE_MAX, and each point inside the other ship. Rows as cornersIn's, kind 2, the index naming both ridges (a's × b's count + b's). */
  const RIDGE_MAX = 0.5;
  function ridgesIn(a, b, out, n) {
    const A = rot(a.q), B = rot(b.q), ra = ridgesOf(a.sh), rb = ridgesOf(b.sh), Ea = ra.E, Eb = rb.E, Ga = gridOf(a.sh), Gb = gridOf(b.sh);
    const ca = a.sh.com, cb = b.sh.com, rr = (b.sh.radius + 1) ** 2;
    for (let r = 0; r < Ea.length; r += 6) {
      const ax = Ea[r + 3], lx = Ea[r] - ca.x, ly = Ea[r + 1] - ca.y, lz = Ea[r + 2] - ca.z;
      const wx = a.x.x + A[0] * lx + A[1] * ly + A[2] * lz, wy = a.x.y + A[3] * lx + A[4] * ly + A[5] * lz, wz = a.x.z + A[6] * lx + A[7] * ly + A[8] * lz;
      const dx = wx - b.x.x, dy = wy - b.x.y, dz = wz - b.x.z;
      if (dx * dx + dy * dy + dz * dz > rr) continue;
      /* the ridge in b's grid: start P, direction d; its way out o */
      const px = B[0] * dx + B[3] * dy + B[6] * dz + cb.x, py = B[1] * dx + B[4] * dy + B[7] * dz + cb.y, pz = B[2] * dx + B[5] * dy + B[8] * dz + cb.z;
      const ux = A[ax], uy = A[3 + ax], uz = A[6 + ax];
      const ex = B[0] * ux + B[3] * uy + B[6] * uz, ey = B[1] * ux + B[4] * uy + B[7] * uz, ez = B[2] * ux + B[5] * uy + B[8] * uz;
      const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3, s1 = Ea[r + 4], s2 = Ea[r + 5];
      const vx = A[a1] * s1 + A[a2] * s2, vy = A[3 + a1] * s1 + A[3 + a2] * s2, vz = A[6 + a1] * s1 + A[6 + a2] * s2;
      const ox = B[0] * vx + B[3] * vy + B[6] * vz, oy = B[1] * vx + B[4] * vy + B[7] * vz, oz = B[2] * vx + B[5] * vy + B[8] * vz;
      const mx = px + 0.5 * ex, my = py + 0.5 * ey, mz = pz + 0.5 * ez;
      if (mx < Gb.x0 - 1.5 || mx > Gb.x1 + 1.5 || my < Gb.y0 - 1.5 || my > Gb.y1 + 1.5 || mz < Gb.z0 - 1.5 || mz > Gb.z1 + 1.5) continue;
      for (let i = Math.floor(mx - 1.5); i <= Math.ceil(mx + 1.5); i++) for (let j = Math.floor(my - 1.5); j <= Math.ceil(my + 1.5); j++) for (let k = Math.floor(mz - 1.5); k <= Math.ceil(mz + 1.5); k++)
      for (let s = rb.at(i, j, k); s >= 0; s = rb.nx[s]) {
        const bx = Eb[6 * s + 3], c = ex * (bx === 0) + ey * (bx === 1) + ez * (bx === 2), den = 1 - c * c;
        if (den < 0.04) continue;                                        /* nearly parallel: the corners' case */
        const w0x = px - i, w0y = py - j, w0z = pz - k, dw = ex * w0x + ey * w0y + ez * w0z, fw = bx === 0 ? w0x : bx === 1 ? w0y : w0z;
        const sa = (c * fw - dw) / den, tb = (fw - c * dw) / den;
        if (!(sa > 0 && sa < 1 && tb > 0 && tb < 1)) continue;
        /* n = d × e, out of b's ridge */
        let nx = bx === 0 ? 0 : bx === 1 ? -ez : ey, ny = bx === 0 ? ez : bx === 1 ? 0 : -ex, nz = bx === 0 ? -ey : bx === 1 ? ex : 0;
        const b1 = (bx + 1) % 3, b2 = (bx + 2) % 3, obx = (b1 === 0) * Eb[6 * s + 4] + (b2 === 0) * Eb[6 * s + 5], oby = (b1 === 1) * Eb[6 * s + 4] + (b2 === 1) * Eb[6 * s + 5], obz = (b1 === 2) * Eb[6 * s + 4] + (b2 === 2) * Eb[6 * s + 5];
        const nl = Math.sqrt(den), sg = nx * obx + ny * oby + nz * obz < 0 ? -1 / nl : 1 / nl; nx *= sg; ny *= sg; nz *= sg;
        if (nx * obx + ny * oby + nz * obz < 0.1 || nx * ox + ny * oy + nz * oz > -0.1) continue;   /* not ridge against ridge */
        const qax = px + sa * ex, qay = py + sa * ey, qaz = pz + sa * ez, qbx = i + (bx === 0) * tb, qby = j + (bx === 1) * tb, qbz = k + (bx === 2) * tb;
        const depth = (qbx - qax) * nx + (qby - qay) * ny + (qbz - qaz) * nz;
        if (!(depth > 0 && depth < RIDGE_MAX)) continue;
        if (!Gb.solid(Math.floor(qax - 1e-6 * nx), Math.floor(qay - 1e-6 * ny), Math.floor(qaz - 1e-6 * nz))) continue;   /* a's point inside b */
        /* b's point inside a: back to the world, then into a's grid */
        const hx = qbx - cb.x, hy = qby - cb.y, hz = qbz - cb.z;
        const gx = b.x.x + B[0] * hx + B[1] * hy + B[2] * hz - a.x.x, gy = b.x.y + B[3] * hx + B[4] * hy + B[5] * hz - a.x.y, gz = b.x.z + B[6] * hx + B[7] * hy + B[8] * hz - a.x.z;
        const ax2 = A[0] * gx + A[3] * gy + A[6] * gz + ca.x, ay2 = A[1] * gx + A[4] * gy + A[7] * gz + ca.y, az2 = A[2] * gx + A[5] * gy + A[8] * gz + ca.z;
        const nax = A[0] * (B[0] * nx + B[1] * ny + B[2] * nz) + A[3] * (B[3] * nx + B[4] * ny + B[5] * nz) + A[6] * (B[6] * nx + B[7] * ny + B[8] * nz);
        const nay = A[1] * (B[0] * nx + B[1] * ny + B[2] * nz) + A[4] * (B[3] * nx + B[4] * ny + B[5] * nz) + A[7] * (B[6] * nx + B[7] * ny + B[8] * nz);
        const naz = A[2] * (B[0] * nx + B[1] * ny + B[2] * nz) + A[5] * (B[3] * nx + B[4] * ny + B[5] * nz) + A[8] * (B[6] * nx + B[7] * ny + B[8] * nz);
        if (!Ga.solid(Math.floor(ax2 + 1e-6 * nax), Math.floor(ay2 + 1e-6 * nay), Math.floor(az2 + 1e-6 * naz))) continue;
        const o = n * NS;
        if (o + NS > out.length) return -1;
        const mxw = 0.5 * (qax + qbx) - cb.x, myw = 0.5 * (qay + qby) - cb.y, mzw = 0.5 * (qaz + qbz) - cb.z;
        out[o] = b.x.x + B[0] * mxw + B[1] * myw + B[2] * mzw; out[o + 1] = b.x.y + B[3] * mxw + B[4] * myw + B[5] * mzw; out[o + 2] = b.x.z + B[6] * mxw + B[7] * myw + B[8] * mzw;
        out[o + 3] = B[0] * nx + B[1] * ny + B[2] * nz; out[o + 4] = B[3] * nx + B[4] * ny + B[5] * nz; out[o + 5] = B[6] * nx + B[7] * ny + B[8] * nz;
        out[o + 6] = depth; out[o + 7] = 2; out[o + 8] = (r / 6) * (Eb.length / 6) + s; n++;
      }
    }
    return n;
  }
  /* stride of a ship-against-ship contact: point x y z, normal x y z (from b toward a), depth, whose corner it is (0: a's in
     b, 1: b's in a) and that corner's index in its ship's shape (for warm starting, with the pair's memory) */
  const NS = 9;
  /* the narrowphase: where ships a and b overlap. Each ship's corners in the other's voxels (in that ship's own grid, the
     way corners meet the terrain), every normal turned to point from b toward a. Returns the count; out grows as needed
     (pass the returned buffer back in).
     mem: the pair's memory (pairMem()), kept by the caller from frame to frame for this pair (a and b in the same order):
     with it, a corner takes the face it entered the other ship by, or held last frame.
     ridges: add ridge-across-ridge contacts (ridgesIn), kind 2, with no memory of their own. */
  function pairMem() { return { a: { ok: false }, b: { ok: false } }; }
  function contacts(a, b, out = new Float64Array(64 * NS), mem = null, ridges = false) {
    for (;;) {
      let n = cornersIn(a, b, out, 0, 1, mem && mem.a);
      if (n >= 0) n = cornersIn(b, a, out, n, -1, mem && mem.b);
      if (n >= 0 && ridges) n = ridgesIn(a, b, out, n);
      if (n >= 0) { if (mem) for (const s of [mem.a, mem.b]) { [s.p, s.np] = [s.np, s.p]; [s.f, s.nf] = [s.nf, s.f]; s.ok = true; } return { n, out }; }
      out = new Float64Array(out.length * 2);
    }
  }
  return Object.freeze({ NS, RIDGE_MAX, broad, contacts, octOf, pairMem, pairs, ridgesOf });
})();
