/* ---- Void Mode ships: the ship physics, world (src/ships/; tools/spike/ loads these files as its bench) ---- */
const SHP_WORLD = (() => {
  const {terrainContacts, GS, SLEEP_V, SLEEP_FRAMES, reshape, pieces, shape, body, qrot, v3} = SHP_RIGID;
  const {broad, pairs, contacts, pairMem, NS} = SHP_BROAD;
  const {jointsPrep, jointsSplit, jointsSolve} = SHP_JOINTS;

  /* sh_world.js (the bench copy was tools/spike/world.mjs): many ships in one world, against the terrain and against each other, in one solve. Each frame: the
     broadphase (pairs), a sleeping island woken when a moving ship touches one of its ships, substeps on the fastest ship
     and the fastest pair,
     then per substep: gravity, every awake ship's terrain contacts (terrainContacts, as step finds them) and every pair's
     contacts (contacts, with the pair's memory), all solved together. The same solver as step: split impulse for the
     depth, then sequential impulses with friction in a cone (the two tangents solved together), warm started from the
     substep before (a terrain corner on the same face, a ship's corner on the same face of the same other ship). A pair contact pushes both ships, each by
     its own mass and inertia, except under shock propagation: a ship resting on a lighter one that the ground holds up
     (directly or through the ships under it) treats it as immovable in their contact, so a heavy ship on a light one does
     not sink through it at a few iterations; in free flight both keep their momentum. Joints (joints.mjs) are solved in
     the same iterations. Ships sleep by islands: the ships touching or joined, directly or through others, fall asleep in
     one frame once every one is still, and wake together. One ship alone in a world moves as step moves it, up to the
     order of the sums. */

  const WC = 31;   /* stride of a world contact (see the layout in solve) */

  function world(bodies, joints = []) {
    return { bodies, joints, bp: broad(), mems: new Map(), out: new Float64Array(64 * NS), C: new Float64Array(256 * WC), side: [],
      tick: 0, hPrev: 0, substeps: 0, pairs: 0, pairContacts: 0, woken: 0 };
  }

  /* reshape (rigid.mjs) for a ship in a world: its joints keep their anchors where they were on the ship, its pairs forget
     their warm impulses (the corners they were kept for are gone), and its island wakes. A ship whose cells no longer
     touch breaks up: the largest piece stays b and every other piece becomes a new body at the end of w.bodies, turned as
     b is, with ω and its blocks' own velocities, so momentum and angular momentum are kept. A joint whose anchor was on a
     piece that left goes with that piece. Returns reshape's Δ for b, or null. */
  function reshapeShip(w, b, cells) {
    const parts = pieces(cells); if (!parts.length) return null;
    const oc = b.sh.com, moved = [];   /* each joint end on b: its anchor in ship space */
    for (const j of w.joints) for (const s of [0, 1]) if ((s ? j.b : j.a) === b) { const l = s ? j.lb : j.la; moved.push([j, s, l[0] + oc.x, l[1] + oc.y, l[2] + oc.z]); }
    const d = reshape(b, parts[0]), news = [];
    for (let p = 1; p < parts.length; p++) {
      const sh = shape(parts[p]), c = sh.com, r = qrot(b.q, v3(c.x - b.sh.com.x, c.y - b.sh.com.y, c.z - b.sh.com.z));
      const nb = body(sh, v3(b.x.x + r.x, b.x.y + r.y, b.x.z + r.z), { ...b.q });
      nb.v = v3(b.v.x + b.w.y * r.z - b.w.z * r.y, b.v.y + b.w.z * r.x - b.w.x * r.z, b.v.z + b.w.x * r.y - b.w.y * r.x); nb.w = v3(b.w.x, b.w.y, b.w.z);
      news.push(nb); w.bodies.push(nb);
    }
    for (const [j, s, x, y, z] of moved) {   /* the piece whose nearest cell centre is closest to the anchor */
      let best = b, bd = Infinity;
      parts.forEach((cs, p) => { for (const [i, jj, k] of cs) { const e = (i + 0.5 - x) ** 2 + (jj + 0.5 - y) ** 2 + (k + 0.5 - z) ** 2; if (e < bd) { bd = e; best = p ? news[p - 1] : b; } } });
      const l = s ? j.lb : j.la, c = best.sh.com; l[0] = x - c.x; l[1] = y - c.y; l[2] = z - c.z; if (s) j.b = best; else j.a = best;
    }
    const i = w.bodies.indexOf(b);
    for (const k of w.mems.keys()) if (Math.floor(k / 65536) === i || k % 65536 === i) w.mems.delete(k);
    wakeUp(b);
    return d;
  }

  function prep(b) {
    const np = b.sh.P.length / 3;
    if (!b.gbuf || b.gbuf.length < np * GS || !b.Wm) {
      b.warm = new Float64Array(np * 4); b.pp = new Float64Array(np * 3); b.gbuf = new Float64Array(np * GS); b.ppOk = false;
      b.cbuf = null; b.Rm = new Float64Array(9); b.Wm = new Float64Array(9); b.qv = new Float64Array(6); b.S = new Float64Array(18);
      b.ix = 0; b.isle = null;
    }
  }
  /* the rotation matrix and the world inverse inertia R Iinv R^T, for this substep */
  function frame(b) {
    const { w: qw, x: qx, y: qy, z: qz } = b.q, Ii = b.sh.Iinv, R = b.Rm, W = b.Wm;
    const xx = qx * qx, yy = qy * qy, zz = qz * qz, xy = qx * qy, xz = qx * qz, yz = qy * qz, wx = qw * qx, wy = qw * qy, wz = qw * qz;
    R[0] = 1 - 2 * (yy + zz); R[1] = 2 * (xy - wz); R[2] = 2 * (xz + wy);
    R[3] = 2 * (xy + wz); R[4] = 1 - 2 * (xx + zz); R[5] = 2 * (yz - wx);
    R[6] = 2 * (xz - wy); R[7] = 2 * (yz + wx); R[8] = 1 - 2 * (xx + yy);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      let s = 0; for (let k = 0; k < 3; k++) for (let l = 0; l < 3; l++) s += R[3 * r + k] * Ii[3 * k + l] * R[3 * c + l];
      W[3 * r + c] = s;
    }
  }
  /* the effective inverse mass along a at r: 1/m + a . ((W (r x a)) x r); a sleeper is held where it is (none) */
  /* the same across: an impulse along a, the point's speed along d (a and d at right angles, so no 1/m term) */
  function kx(b, rx, ry, rz, ax, ay, az, dx, dy, dz) {
    if (b.asleep) return 0;
    const W = b.Wm, cx = ry * az - rz * ay, cy = rz * ax - rx * az, cz = rx * ay - ry * ax;
    const ix = W[0] * cx + W[1] * cy + W[2] * cz, iy = W[3] * cx + W[4] * cy + W[5] * cz, iz = W[6] * cx + W[7] * cy + W[8] * cz;
    return dx * (iy * rz - iz * ry) + dy * (iz * rx - ix * rz) + dz * (ix * ry - iy * rx);
  }
  function km(b, rx, ry, rz, ax, ay, az) {
    if (b.asleep) return 0;
    const W = b.Wm, cx = ry * az - rz * ay, cy = rz * ax - rx * az, cz = rx * ay - ry * ax;
    const ix = W[0] * cx + W[1] * cy + W[2] * cz, iy = W[3] * cx + W[4] * cy + W[5] * cz, iz = W[6] * cx + W[7] * cy + W[8] * cz;
    return 1 / b.sh.mass + ax * (iy * rz - iz * ry) + ay * (iz * rx - ix * rz) + az * (ix * ry - iy * rx);
  }
  /* an impulse j along d at r: on the velocity (v, w), or on the pseudo-velocity (qv) */
  function push(b, rx, ry, rz, dx, dy, dz, j) {
    if (b.asleep) return;
    const im = 1 / b.sh.mass, W = b.Wm, v = b.v, w = b.w;
    v.x += dx * j * im; v.y += dy * j * im; v.z += dz * j * im;
    const cx = (ry * dz - rz * dy) * j, cy = (rz * dx - rx * dz) * j, cz = (rx * dy - ry * dx) * j;
    w.x += W[0] * cx + W[1] * cy + W[2] * cz; w.y += W[3] * cx + W[4] * cy + W[5] * cz; w.z += W[6] * cx + W[7] * cy + W[8] * cz;
  }
  function pushQ(b, rx, ry, rz, dx, dy, dz, j) {
    if (b.asleep) return;
    const im = 1 / b.sh.mass, W = b.Wm, q = b.qv;
    q[0] += dx * j * im; q[1] += dy * j * im; q[2] += dz * j * im;
    const cx = (ry * dz - rz * dy) * j, cy = (rz * dx - rx * dz) * j, cz = (rx * dy - ry * dx) * j;
    q[3] += W[0] * cx + W[1] * cy + W[2] * cz; q[4] += W[3] * cx + W[4] * cy + W[5] * cz; q[5] += W[6] * cx + W[7] * cy + W[8] * cz;
  }
  const speedOf = b => b.asleep ? 0 : Math.hypot(b.v.x, b.v.y, b.v.z) + Math.hypot(b.w.x, b.w.y, b.w.z) * b.sh.radius;
  /* waking a ship wakes its island: every ship it fell asleep with */
  const wakeUp = b => { const s = b.isle; if (s) for (const o of s) { o.asleep = false; o.still = 0; o.isle = null; } b.asleep = false; b.still = 0; };

  /* the solve order (opts.order): terrain contacts first, then each pair's by the height of its lower ship, so the support
     from the ground climbs a stack within one pass. A tie keeps the order the contacts were found in. */
  let OY = new Float64Array(0);
  const byHeight = (p, q) => OY[p] - OY[q] || p - q;
  /* one frame of dt seconds for every ship in w. opts as step: g, e, mu, iters, warm, sleep, edges, split, cone, plus shock,
     order and ridges (ridge-across-ridge contacts between ships, broad.mjs's ridgesIn; on by default, the owner's call). */
  function worldStep(w, solid, dt, opts = {}) {
    const B = w.bodies, N = B.length;
    const g = opts.g ?? -20, e = opts.e ?? 0, mu = opts.mu ?? 0.5, iters = opts.iters ?? 6, slop = 0.01, beta = 0.25;
    const warm = opts.warm ?? true, edges = opts.edges ?? true, split = opts.split ?? true, shock = opts.shock ?? true, order = opts.order ?? true, cone = opts.cone ?? true, ridges = opts.ridges ?? true;
    for (let i = 0; i < N; i++) { const b = B[i]; prep(b); b.ix = i; }
    /* a ship woken from outside (wake) wakes its island; joined ships wake together, and two joined ships do not collide
       unless the joint says so */
    for (const b of B) if (!b.asleep && b.isle) { wakeUp(b); b.isle = null; }
    const J = w.joints, skip = new Set();
    if (J.length) {
      for (let ch = true; ch;) { ch = false; for (const j of J) if (j.b && j.a.asleep !== j.b.asleep) { wakeUp(j.a.asleep ? j.a : j.b); ch = true; } }
      for (const j of J) if (j.b && !j.collide) { const i = j.a.ix, k = j.b.ix; skip.add(Math.min(i, k) * 65536 + Math.max(i, k)); }
    }
    /* the pairs, and the sleepers an awake ship touches. A moving ship wakes the island of a sleeper it touches; then the
       pairs are found again, since two ships asleep were not paired (at most 4 rounds) */
    let bp, act, n = 1, woke = true; w.woken = 0;
    for (let round = 0; woke && round < 4; round++) {
    bp = pairs(B, dt, w.bp); act = []; n = 1; woke = false;
    for (let k = 0; k < bp.n; k++) {
      const i = bp.out[2 * k], j = bp.out[2 * k + 1], a = B[i], b = B[j], key = i * 65536 + j;
      if (skip.size && skip.has(Math.min(i, j) * 65536 + Math.max(i, j))) continue;
      let mem = w.mems.get(key); if (!mem) { mem = pairMem(); w.mems.set(key, mem); }
      if (a.asleep !== b.asleep) {
        const r = contacts(a, b, w.out, null, ridges); w.out = r.out;
        if (!r.n) continue;
        /* a moving ship wakes the sleeper it touches, and so its island; a still one rests on it as on the terrain until
           it falls asleep, then joins its island (they never wake each other) */
        if (speedOf(a.asleep ? b : a) >= SLEEP_V) { wakeUp(a.asleep ? a : b); w.woken++; woke = true; }
      }
      act.push(i, j, mem);
      n = Math.max(n, Math.ceil((speedOf(a) + speedOf(b)) * dt / 0.25));
    } }
    const tch = new Uint8Array(act.length / 3);   /* the pairs that touched in some substep */
    for (const b of B) n = Math.max(n, Math.ceil(speedOf(b) * dt / 0.25));
    n = Math.min(32, n);
    const h = dt / n, hs = w.hPrev ? h / w.hPrev : 1;
    w.hPrev = h;
    for (const b of B) b.contacts = 0;
    let pc = 0;
    for (let s = 0; s < n; s++) {
      const tick = ++w.tick;
      let nc = 0, heavy = false;   /* heavy: some ship rests on a lighter one */
      const add = () => { if ((nc + 1) * WC > w.C.length) { const G = new Float64Array(w.C.length * 2); G.set(w.C); w.C = G; } return nc++ * WC; };
      /* layout: 0 ia, 1 ib (-1: the terrain), 2-4 ra, 5-7 rb, 8-10 n, 11 depth, 12 kn, 13-15 t1, 16-18 t2, 19 kt1, 20 kt2,
         21-23 the impulses (normal, t1, t2), 24 the normal speed before the solve, 25 the split impulse, 26 kind (0 terrain,
         1 pair), 27 corner, 28 face code, 29 the lower ship's share of the contact's impulses (1; 0 under shock propagation),
         30 kt12 (an impulse along t1, the speed along t2) */
      const basis = (o) => {
        const nx = w.C[o + 8], ny = w.C[o + 9], nz = w.C[o + 10]; let tx, ty, tz;
        if (Math.abs(ny) < 0.9) { tx = -nz; ty = 0; tz = nx; } else { tx = 0; ty = nz; tz = -ny; }
        const tl = Math.hypot(tx, ty, tz); tx /= tl; ty /= tl; tz /= tl;
        const C = w.C; C[o + 13] = tx; C[o + 14] = ty; C[o + 15] = tz; C[o + 16] = ny * tz - nz * ty; C[o + 17] = nz * tx - nx * tz; C[o + 18] = nx * ty - ny * tx;
      };
      const kAlong = (o, d) => { const C = w.C, a = B[C[o]], ib = C[o + 1], s = C[o + 29], up = C[o + 9] > 0;
        let k = km(a, C[o + 2], C[o + 3], C[o + 4], C[o + d], C[o + d + 1], C[o + d + 2]) * (up ? 1 : s);
        if (ib >= 0) k += km(B[ib], C[o + 5], C[o + 6], C[o + 7], C[o + d], C[o + d + 1], C[o + d + 2]) * (up ? s : 1);
        return k; };
      const kAcross = (o) => { const C = w.C, a = B[C[o]], ib = C[o + 1], s = C[o + 29], up = C[o + 9] > 0;
        let k = kx(a, C[o + 2], C[o + 3], C[o + 4], C[o + 13], C[o + 14], C[o + 15], C[o + 16], C[o + 17], C[o + 18]) * (up ? 1 : s);
        if (ib >= 0) k += kx(B[ib], C[o + 5], C[o + 6], C[o + 7], C[o + 13], C[o + 14], C[o + 15], C[o + 16], C[o + 17], C[o + 18]) * (up ? s : 1);
        return k; };
      /* relative velocity of a's point over b's along d (pseudo: the split velocities) */
      const rel = (o, d, pseudo) => { const C = w.C, a = B[C[o]], ib = C[o + 1], dx = C[o + d], dy = C[o + d + 1], dz = C[o + d + 2];
        const rx = C[o + 2], ry = C[o + 3], rz = C[o + 4];
        let vx, vy, vz, wx, wy, wz;
        if (a.asleep) { vx = vy = vz = wx = wy = wz = 0; }
        else if (pseudo) { const q = a.qv; vx = q[0]; vy = q[1]; vz = q[2]; wx = q[3]; wy = q[4]; wz = q[5]; } else { vx = a.v.x; vy = a.v.y; vz = a.v.z; wx = a.w.x; wy = a.w.y; wz = a.w.z; }
        let u = (vx + wy * rz - wz * ry) * dx + (vy + wz * rx - wx * rz) * dy + (vz + wx * ry - wy * rx) * dz;
        if (ib >= 0 && !B[ib].asleep) { const b = B[ib], sx = C[o + 5], sy = C[o + 6], sz = C[o + 7];
          if (pseudo) { const q = b.qv; vx = q[0]; vy = q[1]; vz = q[2]; wx = q[3]; wy = q[4]; wz = q[5]; } else { vx = b.v.x; vy = b.v.y; vz = b.v.z; wx = b.w.x; wy = b.w.y; wz = b.w.z; }
          u -= (vx + wy * sz - wz * sy) * dx + (vy + wz * sx - wx * sz) * dy + (vz + wx * sy - wy * sx) * dz; }
        return u; };
      const imp = (o, d, j, pseudo) => { const C = w.C, f = pseudo ? pushQ : push, ib = C[o + 1], s = C[o + 29], up = C[o + 9] > 0;
        f(B[C[o]], C[o + 2], C[o + 3], C[o + 4], C[o + d], C[o + d + 1], C[o + d + 2], up ? j : j * s);
        if (ib >= 0) f(B[ib], C[o + 5], C[o + 6], C[o + 7], C[o + d], C[o + d + 1], C[o + d + 2], up ? -j * s : -j); };
      /* gravity, then each awake ship's terrain contacts */
      for (let bi = 0; bi < N; bi++) {
        const b = B[bi]; if (b.asleep) continue;
        b.v.y += g * h; frame(b); b.qv.fill(0);
        const S = b.S, R = b.Rm; S[0] = b.x.x; S[1] = b.x.y; S[2] = b.x.z; S[3] = b.v.x; S[4] = b.v.y; S[5] = b.v.z; S[6] = b.w.x; S[7] = b.w.y; S[8] = b.w.z;
        for (let k = 0; k < 9; k++) S[9 + k] = R[k];
        const ng = terrainContacts(b, solid, S, edges, b.gbuf), G = b.gbuf, WS = b.warm, np = b.sh.P.length / 3;
        for (let k = 0; k < ng; k++) {
          const q = k * GS, ci = G[q], code = G[q + 8], o = add(), C = w.C;
          C[o] = bi; C[o + 1] = -1; C[o + 2] = G[q + 1]; C[o + 3] = G[q + 2]; C[o + 4] = G[q + 3];
          C[o + 8] = G[q + 4]; C[o + 9] = G[q + 5]; C[o + 10] = G[q + 6]; C[o + 11] = G[q + 7]; C[o + 26] = 0; C[o + 27] = ci; C[o + 28] = code; C[o + 29] = 1;
          if (warm && code && WS[4 * ci + 3] === code) { C[o + 21] = WS[4 * ci] * hs; C[o + 22] = WS[4 * ci + 1] * hs; C[o + 23] = WS[4 * ci + 2] * hs; }
          else { C[o + 21] = 0; C[o + 22] = 0; C[o + 23] = 0; }
          WS[4 * ci + 3] = -code;
        }
        for (let i = 0; i < np; i++) if (WS[4 * i + 3] > 0) WS[4 * i + 3] = 0;   /* a corner out of contact forgets */
        b.contacts = Math.max(b.contacts, ng);
      }
      /* each pair's contacts */
      for (let k = 0; k < act.length; k += 3) {
        const i = act[k], j = act[k + 1], mem = act[k + 2], a = B[i], b = B[j];
        const r = contacts(a, b, w.out, mem, ridges); w.out = r.out;
        if (r.n) tch[k / 3] = 1;
        for (let c = 0, rw; c < r.n; c++) {
          const q = c * NS, O = r.out, kd = O[q + 7], sd = kd === 2 ? null : kd ? mem.b : mem.a, ci = O[q + 8], face = sd ? sd.f[ci] : 7, o = add(), C = w.C;
          C[o] = i; C[o + 1] = j;
          C[o + 2] = O[q] - a.x.x; C[o + 3] = O[q + 1] - a.x.y; C[o + 4] = O[q + 2] - a.x.z;
          C[o + 5] = O[q] - b.x.x; C[o + 6] = O[q + 1] - b.x.y; C[o + 7] = O[q + 2] - b.x.z;
          C[o + 8] = O[q + 3]; C[o + 9] = O[q + 4]; C[o + 10] = O[q + 5]; C[o + 11] = O[q + 6]; C[o + 26] = 1; C[o + 27] = ci; C[o + 28] = face;
          C[o + 29] = 1;
          if (shock && Math.abs(O[q + 4]) > 0.7) { const lo = O[q + 4] > 0 ? b : a, hi = lo === a ? b : a; if (lo.sh.mass < hi.sh.mass) { C[o + 29] = 0; heavy = true; } }
          if (sd && !sd.wj) { sd.wj = new Float64Array(sd.f.length * 3); sd.wc = new Uint8Array(sd.f.length); sd.wt = new Int32Array(sd.f.length); }
          if (sd && warm && sd.wt[ci] === tick - 1 && sd.wc[ci] === face) { C[o + 21] = sd.wj[3 * ci] * hs; C[o + 22] = sd.wj[3 * ci + 1] * hs; C[o + 23] = sd.wj[3 * ci + 2] * hs; }
          else if (!sd && warm && (rw = mem.rw && mem.rw.get(ci)) && rw[3] === tick - 1) { C[o + 21] = rw[0] * hs; C[o + 22] = rw[1] * hs; C[o + 23] = rw[2] * hs; }   /* a ridge row (face 7): by its two ridges */
          else { C[o + 21] = 0; C[o + 22] = 0; C[o + 23] = 0; }
          w.side[nc - 1] = sd || mem;
          a.contacts++; b.contacts++;
        }
        pc += r.n;
      }
      /* shock propagation: only a ship held up by the ground, directly or through the ships under it, counts as heavier
         to the ship on top; a stack in free flight keeps its momentum */
      const C = w.C;
      if (heavy) {
        for (const b of B) b.grounded = !!b.asleep;
        for (let c = 0; c < nc; c++) { const o = c * WC; if (C[o + 26] === 0 && C[o + 9] > 0.7) B[C[o]].grounded = true; }
        for (let round = 0, ch = true; ch && round < N; round++) { ch = false;
          for (let c = 0; c < nc; c++) { const o = c * WC; if (C[o + 26] !== 1 || Math.abs(C[o + 9]) <= 0.7) continue;
            const up = C[o + 9] > 0, lo = B[up ? C[o + 1] : C[o]], hi = B[up ? C[o] : C[o + 1]];
            if (lo.grounded && !hi.grounded) { hi.grounded = true; ch = true; } } }
        for (let c = 0; c < nc; c++) { const o = c * WC; if (C[o + 29] === 1) continue;
          const up = C[o + 9] > 0, lo = B[up ? C[o + 1] : C[o]], hi = B[up ? C[o] : C[o + 1]];
          if (!lo.grounded || hi.asleep) C[o + 29] = 1; }
      }
      /* the masses along each direction, the speed before the solve, then the warm impulses */
      for (let c = 0; c < nc; c++) {
        const o = c * WC; basis(o);
        C[o + 24] = rel(o, 8, false);
        C[o + 12] = kAlong(o, 8); C[o + 19] = kAlong(o, 13); C[o + 20] = kAlong(o, 16); if (cone) C[o + 30] = kAcross(o);
        if (C[o + 26] === 0) { const b = B[C[o]], ci = C[o + 27]; b.warm[4 * ci + 3] = -b.warm[4 * ci + 3]; }
        const jn = C[o + 21], j1 = C[o + 22], j2 = C[o + 23];
        if (jn || j1 || j2) { imp(o, 8, jn, false); imp(o, 13, j1, false); imp(o, 16, j2, false); }
      }
      for (const b of B) if (!b.asleep) b.ppOk = true;
      if (!w.ord || w.ord.length < nc) w.ord = new Int32Array(nc * 2);
      const ORD = w.ord;
      for (let c = 0; c < nc; c++) ORD[c] = c;
      if (order) {
        if (OY.length < nc) OY = new Float64Array(nc * 2);
        for (let c = 0; c < nc; c++) { const o = c * WC; OY[c] = C[o + 1] < 0 ? -Infinity : Math.min(B[C[o]].x.y, B[C[o + 1]].x.y); }
        ORD.subarray(0, nc).sort(byHeight);
      }
      if (J.length) jointsPrep(J, hs, warm);
      /* split impulse: the depth pushed out through the pseudo-velocity, for this substep's move only */
      for (let it = 0; it < iters; it++) if (J.length) jointsSplit(J, beta, h);
      if (split) for (let it = 0; it < iters; it++) for (let k = 0; k < nc; k++) {
        const o = ORD[k] * WC; if (it === 0) C[o + 25] = 0;
        let j = (beta / h * Math.max(0, C[o + 11] - slop) - rel(o, 8, true)) / C[o + 12];
        const old = C[o + 25]; C[o + 25] = Math.max(0, old + j); j = C[o + 25] - old;
        if (j !== 0) imp(o, 8, j, true);
      }
      for (let it = 0; it < iters; it++) { if (J.length) jointsSolve(J, h); for (let k = 0; k < nc; k++) {
        const o = ORD[k] * WC;
        const target = Math.max(split ? 0 : beta / h * Math.max(0, C[o + 11] - slop), -e * Math.min(C[o + 24], 0));
        let j = (target - rel(o, 8, false)) / C[o + 12];
        const old = C[o + 21]; C[o + 21] = Math.max(0, old + j); j = C[o + 21] - old;
        if (j !== 0) imp(o, 8, j, false);
        const lim = mu * C[o + 21];
        /* friction in a cone, as step: both tangents as one 2x2 system, then kept within lim as one vector */
        if (cone) {
          const t0 = C[o + 22], t1 = C[o + 23], v0 = rel(o, 13, false), v1 = rel(o, 16, false);
          const k0 = C[o + 19], k1 = C[o + 20], k01 = C[o + 30], det = k0 * k1 - k01 * k01;
          let a0, a1;
          if (det > 1e-12 * k0 * k1) { a0 = t0 - (k1 * v0 - k01 * v1) / det; a1 = t1 - (k0 * v1 - k01 * v0) / det; }
          else { a0 = t0 - v0 / k0; a1 = t1 - v1 / k1; }
          const m = Math.hypot(a0, a1); if (m > lim) { const f = m > 0 ? lim / m : 0; a0 *= f; a1 *= f; }
          C[o + 22] = a0; C[o + 23] = a1;
          if (a0 !== t0) imp(o, 13, a0 - t0, false);
          if (a1 !== t1) imp(o, 16, a1 - t1, false);
        } else for (let t = 0; t < 2; t++) {
          const d = 13 + 3 * t;
          let jt = -rel(o, d, false) / C[o + 19 + t]; const ot = C[o + 22 + t];
          C[o + 22 + t] = Math.max(-lim, Math.min(lim, ot + jt)); jt = C[o + 22 + t] - ot;
          if (jt !== 0) imp(o, d, jt, false);
        }
      } }
      /* keep the impulses for the next substep */
      for (let c = 0; c < nc; c++) {
        const o = c * WC, ci = C[o + 27];
        if (C[o + 26] === 0) { const WS = B[C[o]].warm; WS[4 * ci] = C[o + 21]; WS[4 * ci + 1] = C[o + 22]; WS[4 * ci + 2] = C[o + 23]; }
        else if (C[o + 28] === 7) { const m = w.side[c]; if (!m.rw) m.rw = new Map(); let rw = m.rw.get(ci); if (!rw) m.rw.set(ci, rw = new Float64Array(4)); rw[0] = C[o + 21]; rw[1] = C[o + 22]; rw[2] = C[o + 23]; rw[3] = tick; }
        else { const sd = w.side[c]; sd.wj[3 * ci] = C[o + 21]; sd.wj[3 * ci + 1] = C[o + 22]; sd.wj[3 * ci + 2] = C[o + 23]; sd.wc[ci] = C[o + 28]; sd.wt[ci] = tick; }
      }
      /* move */
      for (const b of B) {
        if (b.asleep) continue;
        const q = b.qv; b.x.x += (b.v.x + q[0]) * h; b.x.y += (b.v.y + q[1]) * h; b.x.z += (b.v.z + q[2]) * h;
        const ex = b.w.x + q[3], ey = b.w.y + q[4], ez = b.w.z + q[5], Q = b.q;
        const dw = -ex * Q.x - ey * Q.y - ez * Q.z, dx = ex * Q.w + ey * Q.z - ez * Q.y, dy = -ex * Q.z + ey * Q.w + ez * Q.x, dz = ex * Q.y - ey * Q.x + ez * Q.w;
        Q.w += 0.5 * h * dw; Q.x += 0.5 * h * dx; Q.y += 0.5 * h * dy; Q.z += 0.5 * h * dz;
        const qn = Math.hypot(Q.w, Q.x, Q.y, Q.z) || 1; Q.w /= qn; Q.x /= qn; Q.y /= qn; Q.z /= qn;
      }
    }
    w.substeps = n; w.pairs = act.length / 3; w.pairContacts = pc;
    /* still, as step: under SLEEP_V for SLEEP_FRAMES frames in a row */
    const sleepAfter = opts.sleep ?? SLEEP_FRAMES;
    for (const b of B) {
      if (b.asleep) { b.contacts = 0; continue; }
      b.substeps = n;
      if (sleepAfter > 0 && speedOf(b) < SLEEP_V) b.still++; else b.still = 0;
    }
    /* islands: the ships joined or touching this frame, directly or through others, with the ships each fell asleep with,
       sleep together, in one frame, once every one of them is still; waking one wakes them all (wakeUp) */
    if (sleepAfter > 0) {
      if (!w.isl || w.isl.length !== N) { w.isl = new Int32Array(N); w.ready = new Uint8Array(N); }
      const P = w.isl, ok = w.ready, root = i => { while (P[i] !== i) i = P[i] = P[P[i]]; return i; };
      const join = (i, k) => { const r1 = root(i), r2 = root(k); if (r1 !== r2) P[r1] = r2; };
      for (let i = 0; i < N; i++) { P[i] = i; ok[i] = 1; }
      for (let k = 0; k < act.length; k += 3) if (tch[k / 3]) join(act[k], act[k + 1]);
      for (const j of J) if (j.b) join(j.a.ix, j.b.ix);
      for (const b of B) if (b.isle) join(b.ix, b.isle[0].ix);
      for (let i = 0; i < N; i++) { const b = B[i]; if (!b.asleep && b.still < sleepAfter) ok[root(i)] = 0; }
      for (let i = 0; i < N; i++) { const r = root(i); if (ok[r] === 1 && !B[i].asleep) ok[r] = 2; }   /* 2: ready, and some ship of it awake */
      let isles = null;
      for (let i = 0; i < N; i++) { const r = root(i); if (ok[r] !== 2) continue;
        if (!isles) isles = new Map(); let s = isles.get(r); if (!s) { s = []; isles.set(r, s); } s.push(B[i]); }
      if (isles) for (const s of isles.values()) for (const b of s) { b.asleep = true; b.isle = s; b.v.x = b.v.y = b.v.z = 0; b.w.x = b.w.y = b.w.z = 0; }
    }
    return w;
  }
  return Object.freeze({ WC, reshapeShip, world, worldStep });
})();
VOX_EX.push({ SHP_RIGID, SHP_BROAD, SHP_JOINTS, SHP_WORLD });
