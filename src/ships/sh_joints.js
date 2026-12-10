/* ---- Void Mode ships: the ship physics, joints (src/ships/; tools/spike/ loads these files as its bench) ---- */
const SHP_JOINTS = (() => {
  /* sh_joints.js (the bench copy was tools/spike/joints.mjs): joints between ships, solved inside the world step (world.mjs) with the contacts. A joint holds an anchor
     point of ship a on the same point of ship b (or of the world, b null), and:
       fixed: the two keep the turn between them they had when joined (3 more rows);
       hinge: the two keep one axis in line (2 more rows) and turn freely about it, within limits [lo, hi] (radians, from
         the angle when joined) if given, driven by a motor if given: toward a target speed (rad/s, a's spin about the axis
         relative to b's) with at most maxTorque (an impulse of at most maxTorque x h a substep).
     As the contacts: the error in position or angle is taken out through the split-impulse pseudo-velocity (qv), the
     velocity rows hold the joint rigid, and the impulses are warm started from the substep before. An impulse acts on a
     with +j and on b with -j. Ships joined by a joint do not collide with each other (collide: true to let them). */

  const cross = (ax, ay, az, bx, by, bz, o) => { o[0] = ay * bz - az * by; o[1] = az * bx - ax * bz; o[2] = ax * by - ay * bx; return o; };
  const mv = (M, x, y, z, o) => { o[0] = M[0] * x + M[1] * y + M[2] * z; o[1] = M[3] * x + M[4] * y + M[5] * z; o[2] = M[6] * x + M[7] * y + M[8] * z; return o; };
  const mtv = (M, x, y, z, o) => { o[0] = M[0] * x + M[3] * y + M[6] * z; o[1] = M[1] * x + M[4] * y + M[7] * z; o[2] = M[2] * x + M[5] * y + M[8] * z; return o; };
  /* 3x3 inverse of a symmetric matrix into o (zero when singular) */
  function inv3(m, o) {
    const a = m[0], b = m[1], c = m[2], d = m[3], e = m[4], f = m[5], g = m[6], h = m[7], i = m[8];
    const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
    if (!(Math.abs(det) > 1e-12)) { o.fill(0); return o; }
    const r = 1 / det;
    o[0] = A * r; o[1] = (c * h - b * i) * r; o[2] = (b * f - c * e) * r;
    o[3] = B * r; o[4] = (a * i - c * g) * r; o[5] = (c * d - a * f) * r;
    o[6] = C * r; o[7] = (b * g - a * h) * r; o[8] = (a * e - b * d) * r;
    return o;
  }
  const T = new Float64Array(3), U = new Float64Array(3), A1 = new Float64Array(3), A2 = new Float64Array(3);
  const qmul = (a, b) => ({ w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w });
  const qconj = q => ({ w: q.w, x: -q.x, y: -q.y, z: -q.z });
  const QI = { w: 1, x: 0, y: 0, z: 0 };
  const rotq = (q, x, y, z, o) => {   /* q (x y z) q* */
    const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x);
    o[0] = x + q.w * tx + (q.y * tz - q.z * ty); o[1] = y + q.w * ty + (q.z * tx - q.x * tz); o[2] = z + q.w * tz + (q.x * ty - q.y * tx); return o; };
  /* the world, as the b of a joint. Its first field keeps it off the shape (hidden class) of the vectors and ships: built
     as { x, q, asleep } it made every ship's step 10% slower (pile32 0.495 ms against 0.450), joints or none */
  const STATIC = { world: true, x: { x: 0, y: 0, z: 0 }, q: QI, asleep: true };

  function base(kind, a, b, anchor, opts) {
    const bb = b || STATIC, la = rotq(qconj(a.q), anchor.x - a.x.x, anchor.y - a.x.y, anchor.z - a.x.z, new Float64Array(3));
    const lb = rotq(qconj(bb.q), anchor.x - bb.x.x, anchor.y - bb.x.y, anchor.z - bb.x.z, new Float64Array(3));
    return { kind, a, b: b || null, la, lb, q0: qmul(qconj(bb.q), a.q), collide: !!opts.collide,
      P: new Float64Array(3), L: new Float64Array(3), jl: 0, jm: 0, Pq: new Float64Array(3), Lq: new Float64Array(3), jlq: 0,
      ra: new Float64Array(3), rb: new Float64Array(3), K: new Float64Array(9), Ki: new Float64Array(9), KA: new Float64Array(9), KAi: new Float64Array(9),
      C: new Float64Array(3), E: new Float64Array(3), ax: new Float64Array(3), t1: new Float64Array(3), t2: new Float64Array(3), kax: 0, angle: 0, limit: 0, err: 0 };
  }
  /* a fixed joint: a and b (a ship, or null for the world) held at anchor (a world point) and at their present turn */
  function fixed(a, b, anchor, opts = {}) { return base(1, a, b, anchor, opts); }
  /* a hinge about axis (a world direction) through anchor: opts lo, hi (limits, radians), motor { speed, maxTorque } */
  function hinge(a, b, anchor, axis, opts = {}) {
    const j = base(2, a, b, anchor, opts), bb = b || STATIC, n = Math.hypot(axis.x, axis.y, axis.z);
    j.axa = rotq(qconj(a.q), axis.x / n, axis.y / n, axis.z / n, new Float64Array(3));
    j.axb = rotq(qconj(bb.q), axis.x / n, axis.y / n, axis.z / n, new Float64Array(3));
    /* a reference direction square to the axis, in each ship, for the angle */
    const ux = Math.abs(axis.x / n) < 0.9 ? 1 : 0, uy = ux ? 0 : 1, r = cross(axis.x / n, axis.y / n, axis.z / n, ux, uy, 0, new Float64Array(3)), rl = Math.hypot(r[0], r[1], r[2]);
    r[0] /= rl; r[1] /= rl; r[2] /= rl;
    j.refa = rotq(qconj(a.q), r[0], r[1], r[2], new Float64Array(3)); j.refb = rotq(qconj(bb.q), r[0], r[1], r[2], new Float64Array(3));
    j.lo = opts.lo ?? -Infinity; j.hi = opts.hi ?? Infinity; j.motor = opts.motor || null;
    return j;
  }

  /* a ship's part in a joint: its world inverse inertia, velocity, pseudo-velocity (as world.mjs keeps them) */
  const live = b => b && !b.asleep;
  function addLin(b, x, y, z, j, pseudo) { if (!live(b)) return; const im = j / b.sh.mass; if (pseudo) { b.qv[0] += x * im; b.qv[1] += y * im; b.qv[2] += z * im; } else { b.v.x += x * im; b.v.y += y * im; b.v.z += z * im; } }
  function addAng(b, x, y, z, j, pseudo) { if (!live(b)) return; mv(b.Wm, x * j, y * j, z * j, U);
    if (pseudo) { b.qv[3] += U[0]; b.qv[4] += U[1]; b.qv[5] += U[2]; } else { b.w.x += U[0]; b.w.y += U[1]; b.w.z += U[2]; } }
  /* an impulse (x y z) at the anchor: +a, -b */
  function pointImp(J, x, y, z, pseudo) {
    const a = J.a, b = J.b, ra = J.ra, rb = J.rb;
    addLin(a, x, y, z, 1, pseudo); cross(ra[0], ra[1], ra[2], x, y, z, T); addAng(a, T[0], T[1], T[2], 1, pseudo);
    if (b) { addLin(b, x, y, z, -1, pseudo); cross(rb[0], rb[1], rb[2], x, y, z, T); addAng(b, T[0], T[1], T[2], -1, pseudo); }
  }
  function angImp(J, x, y, z, pseudo) { addAng(J.a, x, y, z, 1, pseudo); if (J.b) addAng(J.b, x, y, z, -1, pseudo); }
  const V = new Float64Array(6);
  function vel(b, pseudo) {
    if (!live(b)) { V.fill(0); return V; }
    if (pseudo) { for (let k = 0; k < 6; k++) V[k] = b.qv[k]; } else { V[0] = b.v.x; V[1] = b.v.y; V[2] = b.v.z; V[3] = b.w.x; V[4] = b.w.y; V[5] = b.w.z; }
    return V;
  }
  const DV = new Float64Array(6);
  /* the anchor's velocity on a less on b (0-2), and a's spin less b's (3-5) */
  function relVel(J, pseudo) {
    const ra = J.ra, rb = J.rb; let v = vel(J.a, pseudo);
    DV[0] = v[0] + v[4] * ra[2] - v[5] * ra[1]; DV[1] = v[1] + v[5] * ra[0] - v[3] * ra[2]; DV[2] = v[2] + v[3] * ra[1] - v[4] * ra[0];
    DV[3] = v[3]; DV[4] = v[4]; DV[5] = v[5];
    if (J.b) { v = vel(J.b, pseudo);
      DV[0] -= v[0] + v[4] * rb[2] - v[5] * rb[1]; DV[1] -= v[1] + v[5] * rb[0] - v[3] * rb[2]; DV[2] -= v[2] + v[3] * rb[1] - v[4] * rb[0];
      DV[3] -= v[3]; DV[4] -= v[4]; DV[5] -= v[5]; }
    return DV;
  }
  /* K for a point: (1/ma + 1/mb) I - [ra] Wa [ra] - [rb] Wb [rb] */
  function addPointK(K, b, r) {
    if (!live(b)) return;
    const im = 1 / b.sh.mass, W = b.Wm, x = r[0], y = r[1], z = r[2];
    /* K += im I - S W S, S = [r]x: column k of S W S is r x (W (r x e_k)) */
    for (let k = 0; k < 3; k++) {
      const ex = k === 0 ? 1 : 0, ey = k === 1 ? 1 : 0, ez = k === 2 ? 1 : 0;
      cross(x, y, z, ex, ey, ez, T); mv(W, T[0], T[1], T[2], U); cross(x, y, z, U[0], U[1], U[2], T);
      K[k] += (k === 0 ? im : 0) - T[0]; K[3 + k] += (k === 1 ? im : 0) - T[1]; K[6 + k] += (k === 2 ? im : 0) - T[2];
    }
  }
  function addAngK(K, b) { if (!live(b)) return; for (let k = 0; k < 9; k++) K[k] += b.Wm[k]; }
  /* u . (Wa + Wb) v */
  const kAng2 = (J, ux, uy, uz, vx, vy, vz) => { let k = 0;
    if (live(J.a)) { mv(J.a.Wm, vx, vy, vz, T); k += ux * T[0] + uy * T[1] + uz * T[2]; }
    if (live(J.b)) { mv(J.b.Wm, vx, vy, vz, T); k += ux * T[0] + uy * T[1] + uz * T[2]; }
    return k; };

  /* each substep, after frame() for every awake ship: the anchors, the masses, the errors, then the warm impulses */
  function jointsPrep(js, hs, warm) {
    for (const J of js) {
      const a = J.a, b = J.b || STATIC;
      if (!live(J.a) && !live(J.b)) { J.off = true; continue; } J.off = false;
      rotq(a.q, J.la[0], J.la[1], J.la[2], J.ra); rotq(b.q, J.lb[0], J.lb[1], J.lb[2], J.rb);
      const pax = a.x.x + J.ra[0], pay = a.x.y + J.ra[1], paz = a.x.z + J.ra[2];
      J.C[0] = pax - (b.x.x + J.rb[0]); J.C[1] = pay - (b.x.y + J.rb[1]); J.C[2] = paz - (b.x.z + J.rb[2]);
      J.K.fill(0); addPointK(J.K, J.a, J.ra); addPointK(J.K, J.b, J.rb); inv3(J.K, J.Ki);
      if (J.kind === 1) {
        /* the turn error: a's turn against b's turn times the turn when joined, as a rotation vector */
        const qt = qmul(b.q, J.q0), e = qmul(a.q, qconj(qt)), s = e.w < 0 ? -2 : 2;
        J.E[0] = s * e.x; J.E[1] = s * e.y; J.E[2] = s * e.z;
        J.KA.fill(0); addAngK(J.KA, J.a); addAngK(J.KA, J.b); inv3(J.KA, J.KAi);
      } else {
        const axa = rotq(a.q, J.axa[0], J.axa[1], J.axa[2], J.ax), axb = rotq(b.q, J.axb[0], J.axb[1], J.axb[2], A1);
        /* t1, t2 square to the axis; the error: how far b's axis has turned off a's */
        const ux = Math.abs(axa[0]) < 0.9 ? 1 : 0, uy = ux ? 0 : 1;
        cross(axa[0], axa[1], axa[2], ux, uy, 0, J.t1); let l = Math.hypot(J.t1[0], J.t1[1], J.t1[2]); J.t1[0] /= l; J.t1[1] /= l; J.t1[2] /= l;
        cross(axa[0], axa[1], axa[2], J.t1[0], J.t1[1], J.t1[2], J.t2);
        cross(axb[0], axb[1], axb[2], axa[0], axa[1], axa[2], T);   /* turning a by T brings its axis onto b's... as an error on a */
        J.E[0] = T[0] * J.t1[0] + T[1] * J.t1[1] + T[2] * J.t1[2]; J.E[1] = T[0] * J.t2[0] + T[1] * J.t2[1] + T[2] * J.t2[2]; J.E[2] = 0;
        const t1 = J.t1, t2 = J.t2, k11 = kAng2(J, t1[0], t1[1], t1[2], t1[0], t1[1], t1[2]), k22 = kAng2(J, t2[0], t2[1], t2[2], t2[0], t2[1], t2[2]);
        const k12 = kAng2(J, t1[0], t1[1], t1[2], t2[0], t2[1], t2[2]);
        const det = k11 * k22 - k12 * k12; J.KAi[0] = k22 / det; J.KAi[1] = -k12 / det; J.KAi[2] = k11 / det;
        J.kax = kAng2(J, axa[0], axa[1], axa[2], axa[0], axa[1], axa[2]);
        /* the angle: a's reference against b's, about the axis */
        const ra2 = rotq(a.q, J.refa[0], J.refa[1], J.refa[2], A1), rb2 = rotq(b.q, J.refb[0], J.refb[1], J.refb[2], A2);
        cross(rb2[0], rb2[1], rb2[2], ra2[0], ra2[1], ra2[2], T);
        J.angle = Math.atan2(T[0] * axa[0] + T[1] * axa[1] + T[2] * axa[2], ra2[0] * rb2[0] + ra2[1] * rb2[1] + ra2[2] * rb2[2]);
        const lim = J.angle <= J.lo ? 1 : J.angle >= J.hi ? -1 : 0;
        if (lim !== J.limit) J.jl = 0;
        J.limit = lim;
      }
      if (warm) {
        J.P[0] *= hs; J.P[1] *= hs; J.P[2] *= hs; J.L[0] *= hs; J.L[1] *= hs; J.L[2] *= hs; J.jl *= hs; J.jm *= hs;
        pointImp(J, J.P[0], J.P[1], J.P[2], false);
        if (J.kind === 1) angImp(J, J.L[0], J.L[1], J.L[2], false);
        else { const x = J.L[0] * J.t1[0] + J.L[1] * J.t2[0] + (J.jl + J.jm) * J.ax[0], y = J.L[0] * J.t1[1] + J.L[1] * J.t2[1] + (J.jl + J.jm) * J.ax[1], z = J.L[0] * J.t1[2] + J.L[1] * J.t2[2] + (J.jl + J.jm) * J.ax[2]; angImp(J, x, y, z, false); }
      } else { J.P.fill(0); J.L.fill(0); J.jl = 0; J.jm = 0; }
      J.Pq.fill(0); J.Lq.fill(0); J.jlq = 0;
    }
  }
  /* one pass of the position rows on the pseudo-velocity: the errors out at rate beta/h */
  function jointsSplit(js, beta, h) {
    const k = beta / h;
    for (const J of js) {
      if (J.off) continue;
      if (J.kind === 1) { const d = relVel(J, true), x = k * J.E[0] + d[3], y = k * J.E[1] + d[4], z = k * J.E[2] + d[5]; mv(J.KAi, -x, -y, -z, U); angImp(J, U[0], U[1], U[2], true); }
      else {
        const d = relVel(J, true), t1 = J.t1, t2 = J.t2;
        const c1 = k * J.E[0] + d[3] * t1[0] + d[4] * t1[1] + d[5] * t1[2], c2 = k * J.E[1] + d[3] * t2[0] + d[4] * t2[1] + d[5] * t2[2];
        const l1 = -(J.KAi[0] * c1 + J.KAi[1] * c2), l2 = -(J.KAi[1] * c1 + J.KAi[2] * c2);
        angImp(J, l1 * t1[0] + l2 * t2[0], l1 * t1[1] + l2 * t2[1], l1 * t1[2] + l2 * t2[2], true);
        if (J.limit) { const err = J.limit > 0 ? J.lo - J.angle : J.angle - J.hi, dv = relVel(J, true), u = dv[3] * J.ax[0] + dv[4] * J.ax[1] + dv[5] * J.ax[2];
          let j = (J.limit * k * Math.max(0, err - 0.002) - u) / J.kax; const o = J.jlq; J.jlq = J.limit > 0 ? Math.max(0, o + j) : Math.min(0, o + j); j = J.jlq - o;
          angImp(J, j * J.ax[0], j * J.ax[1], j * J.ax[2], true); }
      }
      const d = relVel(J, true), x = k * J.C[0] + d[0], y = k * J.C[1] + d[1], z = k * J.C[2] + d[2];
      mv(J.Ki, -x, -y, -z, U); pointImp(J, U[0], U[1], U[2], true);
    }
  }
  /* one pass of the velocity rows: motor, limit, the turn, then the point */
  function jointsSolve(js, h) {
    for (const J of js) {
      if (J.off) continue;
      if (J.kind === 2) {
        if (J.motor) { const d = relVel(J, false), u = d[3] * J.ax[0] + d[4] * J.ax[1] + d[5] * J.ax[2], mx = J.motor.maxTorque * h;
          let j = (J.motor.speed - u) / J.kax; const o = J.jm; J.jm = Math.max(-mx, Math.min(mx, o + j)); j = J.jm - o;
          angImp(J, j * J.ax[0], j * J.ax[1], j * J.ax[2], false); }
        if (J.limit) { const d = relVel(J, false), u = d[3] * J.ax[0] + d[4] * J.ax[1] + d[5] * J.ax[2];
          let j = -u / J.kax; const o = J.jl; J.jl = J.limit > 0 ? Math.max(0, o + j) : Math.min(0, o + j); j = J.jl - o;
          angImp(J, j * J.ax[0], j * J.ax[1], j * J.ax[2], false); }
        const d = relVel(J, false), t1 = J.t1, t2 = J.t2;
        const c1 = d[3] * t1[0] + d[4] * t1[1] + d[5] * t1[2], c2 = d[3] * t2[0] + d[4] * t2[1] + d[5] * t2[2];
        const l1 = -(J.KAi[0] * c1 + J.KAi[1] * c2), l2 = -(J.KAi[1] * c1 + J.KAi[2] * c2);
        J.L[0] += l1; J.L[1] += l2;
        angImp(J, l1 * t1[0] + l2 * t2[0], l1 * t1[1] + l2 * t2[1], l1 * t1[2] + l2 * t2[2], false);
      } else { const d = relVel(J, false); mv(J.KAi, -d[3], -d[4], -d[5], U); J.L[0] += U[0]; J.L[1] += U[1]; J.L[2] += U[2]; angImp(J, U[0], U[1], U[2], false); }
      const d = relVel(J, false); mv(J.Ki, -d[0], -d[1], -d[2], U); J.P[0] += U[0]; J.P[1] += U[1]; J.P[2] += U[2]; pointImp(J, U[0], U[1], U[2], false);
    }
  }
  return Object.freeze({ fixed, hinge, jointsPrep, jointsSolve, jointsSplit });
})();
