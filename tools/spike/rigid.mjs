/* rigid.mjs: the Void Mode physics spike's custom JS rigid body (Phase 0, docs/VOID_MODE_SPIKE.md). A ship is a set of unit
   voxels moving as one body; the world is any solid(x,y,z) test on integer cells. No game code here: the runner (ship.mjs)
   passes the game's solidAt. Contacts are the corners of the ship's surface voxels found inside a solid world cell; the
   solver is sequential impulses with a Baumgarte bias, and substeps keep each point's move under 0.25 blocks (no tunnelling). */

export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
const add = (a, b) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a, b) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const mul = (a, s) => v3(a.x * s, a.y * s, a.z * s), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const len = a => Math.sqrt(dot(a, a));
/* quaternions {w,x,y,z} */
export const qid = () => ({ w: 1, x: 0, y: 0, z: 0 });
export function qrot(q, a) { const u = v3(q.x, q.y, q.z), t = mul(cross(u, a), 2); return add(add(a, mul(t, q.w)), cross(u, t)); }
function qmul(a, b) { return { w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w }; }
function qnorm(q) { const n = Math.hypot(q.w, q.x, q.y, q.z) || 1; return { w: q.w / n, x: q.x / n, y: q.y / n, z: q.z / n }; }
export function qaxis(ax, ang) { const s = Math.sin(ang / 2), n = len(ax) || 1; return { w: Math.cos(ang / 2), x: ax.x / n * s, y: ax.y / n * s, z: ax.z / n * s }; }
const qconj = q => ({ w: q.w, x: -q.x, y: -q.y, z: -q.z });
/* 3x3 as arrays of 9, row-major */
function m3inv(m) { const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det]; }
const m3v = (m, a) => v3(m[0] * a.x + m[1] * a.y + m[2] * a.z, m[3] * a.x + m[4] * a.y + m[5] * a.z, m[6] * a.x + m[7] * a.y + m[8] * a.z);

/* the shape: cells [[i,j,k],...] in ship grid coordinates. Returns the centre of mass, the inverse inertia and the surface
   corners (each relative to the centre of mass). Unit mass per voxel. */
export function shape(cells) {
  const key = (i, j, k) => i + ',' + j + ',' + k, has = new Set(cells.map(c => key(...c)));
  let com = v3();
  for (const [i, j, k] of cells) com = add(com, v3(i + 0.5, j + 0.5, k + 0.5));
  com = mul(com, 1 / cells.length);
  const I = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const [i, j, k] of cells) { const r = sub(v3(i + 0.5, j + 0.5, k + 0.5), com), rr = dot(r, r);
    I[0] += rr - r.x * r.x + 1 / 6; I[4] += rr - r.y * r.y + 1 / 6; I[8] += rr - r.z * r.z + 1 / 6;
    I[1] -= r.x * r.y; I[3] -= r.x * r.y; I[2] -= r.x * r.z; I[6] -= r.x * r.z; I[5] -= r.y * r.z; I[7] -= r.y * r.z; }
  const corners = new Map(), N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (const [i, j, k] of cells) {
    if (N6.every(([a, b, c]) => has.has(key(i + a, j + b, k + c)))) continue;          /* buried: no corner of it is outside */
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) corners.set(key(i + a, j + b, k + c), v3(i + a, j + b, k + c));
  }
  const pts = [...corners.values()].map(p => sub(p, com));
  let radius = 0; for (const p of pts) radius = Math.max(radius, len(p));
  return { cells, com, mass: cells.length, Iinv: m3inv(I), pts, radius, has, key };
}

/* how deep a world point sits in a solid cell, and the way out: the nearest face whose neighbour is open.
   null when the point is in an open cell. Shared with the Rapier runs so both are measured the same way. */
export function pen(solid, p) {
  const cx = Math.floor(p.x), cy = Math.floor(p.y), cz = Math.floor(p.z);
  if (!solid(cx, cy, cz)) return null;
  const f = [[cx + 1 - p.x, 1, 0, 0], [p.x - cx, -1, 0, 0], [cy + 1 - p.y, 0, 1, 0], [p.y - cy, 0, -1, 0], [cz + 1 - p.z, 0, 0, 1], [p.z - cz, 0, 0, -1]];
  let best = null;
  for (const [d, a, b, c] of f) if (!solid(cx + a, cy + b, cz + c) && (!best || d < best.d)) best = { d, n: v3(a, b, c) };
  return best || { d: 1, n: null };                                                         /* buried: no open face next to it */
}

export function body(sh, pos, q) { return { sh, x: { ...pos }, q: q || qid(), v: v3(), w: v3(), contacts: 0 }; }
export const worldPoint = (b, l) => add(b.x, qrot(b.q, l));

/* one step of dt seconds. opts: g (gravity, blocks/s/s, negative down), e (restitution), mu (friction), iters */
export function step(b, solid, dt, opts = {}) {
  const g = opts.g ?? -20, e = opts.e ?? 0, mu = opts.mu ?? 0.5, iters = opts.iters ?? 6, slop = 0.01, beta = 0.25;
  const sh = b.sh, speed = len(b.v) + len(b.w) * sh.radius;
  const n = Math.min(32, Math.max(1, Math.ceil(speed * dt / 0.25)));
  const h = dt / n;
  let touched = 0;
  for (let s = 0; s < n; s++) {
    b.v = add(b.v, v3(0, g * h, 0));
    const R = b.q, Rt = qconj(b.q);
    const IwInv = a => qrot(R, m3v(sh.Iinv, qrot(Rt, a)));                                 /* world inverse inertia, applied */
    const cs = [];
    for (const l of sh.pts) {
      const r = qrot(R, l), p = add(b.x, r), hit = pen(solid, p);
      if (!hit) continue;
      let nrm = hit.n;
      if (!nrm) { const pv = add(b.v, cross(b.w, r)), m = len(pv); nrm = m > 1e-6 ? mul(pv, -1 / m) : v3(0, 1, 0); }
      const km = a => 1 / sh.mass + dot(a, cross(IwInv(cross(r, a)), r));
      const t1 = Math.abs(nrm.y) < 0.9 ? cross(nrm, v3(0, 1, 0)) : cross(nrm, v3(1, 0, 0)), t1n = mul(t1, 1 / len(t1)), t2 = cross(nrm, t1n);
      cs.push({ r, n: nrm, d: hit.d, k: km(nrm), t: [t1n, t2], kt: [km(t1n), km(t2)], jn: 0, jt: [0, 0] });
    }
    touched = Math.max(touched, cs.length);
    for (let it = 0; it < iters; it++) for (const c of cs) {
      const apply = (dir, j) => { b.v = add(b.v, mul(dir, j / sh.mass)); b.w = add(b.w, IwInv(mul(cross(c.r, dir), j))); };
      const vn = dot(add(b.v, cross(b.w, c.r)), c.n);
      if (c.vn0 === undefined) c.vn0 = vn;
      const target = Math.max(beta / h * Math.max(0, c.d - slop), -e * Math.min(c.vn0, 0));
      let j = (target - vn) / c.k;
      const old = c.jn; c.jn = Math.max(0, old + j); j = c.jn - old;
      if (j !== 0) apply(c.n, j);
      /* friction: two fixed tangents, each impulse kept within mu times the normal impulse */
      for (let a = 0; a < 2; a++) {
        const vt = dot(add(b.v, cross(b.w, c.r)), c.t[a]), lim = mu * c.jn;
        let jt = -vt / c.kt[a]; const o = c.jt[a]; c.jt[a] = Math.max(-lim, Math.min(lim, o + jt)); jt = c.jt[a] - o;
        if (jt !== 0) apply(c.t[a], jt);
      }
    }
    b.x = add(b.x, mul(b.v, h));
    const wq = { w: 0, x: b.w.x, y: b.w.y, z: b.w.z }, dq = qmul(wq, b.q);
    b.q = qnorm({ w: b.q.w + 0.5 * h * dq.w, x: b.q.x + 0.5 * h * dq.x, y: b.q.y + 0.5 * h * dq.y, z: b.q.z + 0.5 * h * dq.z });
  }
  b.contacts = touched; b.substeps = n;
  return b;
}

/* the ship as a block source for things aboard (the player in ship coordinates: the Floor Magnet's field). get answers the
   ship's grid only, so the game's own moveBody collides against the deck however the ship moves or turns. */
export function shipSource(sh, solidId, airId) {
  return { get: (x, y, z) => sh.has.has(sh.key(x, y, z)) ? solidId : airId, set() {}, chunk: () => null };
}
/* ship grid coordinates to world and back */
export const toWorld = (b, p) => add(b.x, qrot(b.q, sub(p, b.sh.com)));
export const toShip = (b, p) => add(qrot(qconj(b.q), sub(p, b.x)), b.sh.com);
