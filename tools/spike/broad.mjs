/* broad.mjs: ship against ship, step 1 of 3: the broadphase. Which pairs of ships could touch this frame?
   Each ship gets a world box: its centre of mass plus its radius (the farthest corner) each way, grown by how far it can
   move in dt (its velocity, and its spin times its radius), so a fast ship meets what lies along its path, not only where
   it ends. Sweep and prune on x: the boxes sorted by their low x, each compared only with those starting before it ends.
   The order is kept between calls and re-sorted by insertion, which is nearly linear when ships move a little a frame.
   Two sleeping ships are never a pair; a sleeping ship and an awake one are (the caller wakes the sleeper on contact).
   No allocation a call once the arrays have grown. The narrowphase (voxel against voxel) and the solve come next. */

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
