/* ---- Void Mode ships: the ship physics, rigid (src/ships/; tools/spike/ loads these files as its bench) ---- */
const SHP_RIGID = (() => {
  /* sh_rigid.js (the bench copy was tools/spike/rigid.mjs): the Void Mode physics spike's custom JS rigid body (Phase 0, docs/VOID_MODE_SPIKE.md). A ship is a set of unit
     voxels moving as one body; the world is any solid(x,y,z) test on integer cells. No game code here: the runner (ship.mjs)
     passes the game's solidAt. Contacts are the corners of the ship's surface voxels found inside a solid world cell; the
     solver is sequential impulses with a Baumgarte bias, and substeps keep each point's move under 0.25 blocks (no tunnelling). step() works on scalars and typed arrays only (after
     the spike, the owner's go on growing this body: performance first), warm-starts each corner's contact from the substep
     before, and puts a body that stays still to sleep until wake(b). */

  const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
  const add = (a, b) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a, b) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
  const mul = (a, s) => v3(a.x * s, a.y * s, a.z * s), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const cross = (a, b) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  const len = a => Math.sqrt(dot(a, a));
  /* quaternions {w,x,y,z} */
  const qid = () => ({ w: 1, x: 0, y: 0, z: 0 });
  function qrot(q, a) { const u = v3(q.x, q.y, q.z), t = mul(cross(u, a), 2); return add(add(a, mul(t, q.w)), cross(u, t)); }
  function qmul(a, b) { return { w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w }; }
  function qnorm(q) { const n = Math.hypot(q.w, q.x, q.y, q.z) || 1; return { w: q.w / n, x: q.x / n, y: q.y / n, z: q.z / n }; }
  function qaxis(ax, ang) { const s = Math.sin(ang / 2), n = len(ax) || 1; return { w: Math.cos(ang / 2), x: ax.x / n * s, y: ax.y / n * s, z: ax.z / n * s }; }
  const qconj = q => ({ w: q.w, x: -q.x, y: -q.y, z: -q.z });
  /* 3x3 as arrays of 9, row-major */
  function m3inv(m) { const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
    return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det]; }
  const m3v = (m, a) => v3(m[0] * a.x + m[1] * a.y + m[2] * a.z, m[3] * a.x + m[4] * a.y + m[5] * a.z, m[6] * a.x + m[7] * a.y + m[8] * a.z);

  /* the shape: cells [[i,j,k],...] in ship grid coordinates. Returns the centre of mass, the inverse inertia and the surface
     corners (each relative to the centre of mass), and solid(i, j, k), whether a cell is the ship's. Unit mass per voxel.
     Cells and corners are looked up in dense arrays over the cells' box, not by string, so a 4,096-block ship builds in
     about 1.2 ms (9.6 with strings); the corners come in the same order either way. */
  function shape(cells) {
    let com = v3();
    for (const [i, j, k] of cells) com = add(com, v3(i + 0.5, j + 0.5, k + 0.5));
    com = mul(com, 1 / cells.length);
    const I = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (const [i, j, k] of cells) { const r = sub(v3(i + 0.5, j + 0.5, k + 0.5), com), rr = dot(r, r);
      I[0] += rr - r.x * r.x + 1 / 6; I[4] += rr - r.y * r.y + 1 / 6; I[8] += rr - r.z * r.z + 1 / 6;
      I[1] -= r.x * r.y; I[3] -= r.x * r.y; I[2] -= r.x * r.z; I[6] -= r.x * r.z; I[5] -= r.y * r.z; I[7] -= r.y * r.z; }
    const lo = v3(Infinity, Infinity, Infinity), hi = v3(-Infinity, -Infinity, -Infinity);   /* the cells' box, in ship space */
    for (const [i, j, k] of cells) { lo.x = Math.min(lo.x, i); lo.y = Math.min(lo.y, j); lo.z = Math.min(lo.z, k);
      hi.x = Math.max(hi.x, i + 1); hi.y = Math.max(hi.y, j + 1); hi.z = Math.max(hi.z, k + 1); }
    /* the cells in a dense grid with a border of air, and the corners on the lattice of that box, numbered as first met */
    const X = hi.x - lo.x + 2, Y = hi.y - lo.y + 2, Z = hi.z - lo.z + 2, occ = new Uint8Array(X * Y * Z);
    const at = (i, j, k) => (i - lo.x + 1) + X * ((j - lo.y + 1) + Y * (k - lo.z + 1));
    for (const [i, j, k] of cells) occ[at(i, j, k)] = 1;
    const LX = X - 1, LY = Y - 1, cid = new Int32Array(LX * LY * (Z - 1)).fill(-1), cl = [];
    const lat = (x, y, z) => (x - lo.x) + LX * ((y - lo.y) + LY * (z - lo.z));
    const N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], D6 = N6.map(([a, b, c]) => a + X * (b + Y * c));
    for (const [i, j, k] of cells) {
      const o = at(i, j, k); if (D6.every(d => occ[o + d])) continue;          /* buried: no corner of it is outside */
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) {
        const l = lat(i + a, j + b, k + c); if (cid[l] < 0) { cid[l] = cl.length / 3; cl.push(i + a, j + b, k + c); } }
    }
    /* each corner's outward normal in ship space: the sum of the exposed faces it lies on. flat marks a corner inside one
       flat face (a single axis), whose normal the solver may use for edge contacts (step). */
    const nc = cl.length / 3, acc = new Int32Array(nc * 3);
    for (const [i, j, k] of cells) { const o = at(i, j, k); for (let f = 0; f < 6; f++) {
      if (occ[o + D6[f]]) continue; const [a, b, c] = N6[f];
      for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) {
        const x = a ? i + (a > 0 ? 1 : 0) : i + u, y = b ? j + (b > 0 ? 1 : 0) : j + (a ? u : v), z = c ? k + (c > 0 ? 1 : 0) : k + v;
        const q = 3 * cid[lat(x, y, z)]; acc[q] += a; acc[q + 1] += b; acc[q + 2] += c;
      }
    } }
    const NS = new Float64Array(nc * 3), flat = new Uint8Array(nc);
    for (let i = 0; i < nc; i++) { const n0 = acc[3 * i], n1 = acc[3 * i + 1], n2 = acc[3 * i + 2], m = Math.hypot(n0, n1, n2);
      if (m) { NS[3 * i] = n0 / m; NS[3 * i + 1] = n1 / m; NS[3 * i + 2] = n2 / m; }
      flat[i] = m > 0 && (n0 !== 0) + (n1 !== 0) + (n2 !== 0) === 1 ? 1 : 0; }
    const pts = []; for (let i = 0; i < nc; i++) pts.push(sub(v3(cl[3 * i], cl[3 * i + 1], cl[3 * i + 2]), com));
    let radius = 0; for (const p of pts) radius = Math.max(radius, len(p));
    const P = new Float64Array(pts.length * 3); pts.forEach((p, i) => { P[3 * i] = p.x; P[3 * i + 1] = p.y; P[3 * i + 2] = p.z; });
    const solid = (i, j, k) => i >= lo.x && i < hi.x && j >= lo.y && j < hi.y && k >= lo.z && k < hi.z && occ[at(i, j, k)] === 1;
    return { cells, com, mass: cells.length, Iinv: m3inv(I), pts, P, NS, flat, radius, lo, hi, solid };
  }

  /* how deep a world point sits in a solid cell, and the way out: the nearest face whose neighbour is open.
     null when the point is in an open cell. Shared with the Rapier runs so both are measured the same way. */
  /* penInto for tests and tools: prev (a point, or null) is where the point was a substep before, pc the face (1-6) it held */
  function penFrom(solid, p, prev, pc) {
    const o = new Float64Array(5), r = penInto(solid, p.x, p.y, p.z, o, prev ? [prev.x, prev.y, prev.z] : null, pc || 0);
    return r === 0 ? null : r === 2 ? { d: 1, n: null, f: 0 } : { d: o[0], n: v3(o[1], o[2], o[3]), f: o[4] };
  }
  function pen(solid, p) {
    const o = new Float64Array(5), r = penInto(solid, p.x, p.y, p.z, o, null, 0);
    return r === 0 ? null : r === 2 ? { d: 1, n: null } : { d: o[0], n: v3(o[1], o[2], o[3]) };   /* 2: buried, no open face next to it */
  }

  function body(sh, pos, q) { return { sh, x: { ...pos }, q: q || qid(), v: v3(), w: v3(), contacts: 0, still: 0, asleep: false }; }
  const worldPoint = (b, l) => add(b.x, qrot(b.q, l));

  /* contacts live in one Float64Array per body, CS numbers each: r(0-2) n(3-5) d(6) k(7) t1(8-10) t2(11-13) kt1(14) kt2(15)
     jn(16) jt1(17) jt2(18) vn0(19) jp(20, the split position impulse) kt12(21, how an impulse along t1 moves the point
     along t2). The hot loop works on scalars and these arrays only: no objects a corner or a substep. */
  const CS = 22;
  /* the faces of a cell, as codes 1-6: +x -x +y -y +z -z */
  const FX = [0, 1, -1, 0, 0, 0, 0], FY = [0, 0, 0, 1, -1, 0, 0], FZ = [0, 0, 0, 0, 0, 1, -1];
  /* how deep a point in cell (cx,cy,cz) sits below face f */
  function faceDepth(f, px, py, pz, cx, cy, cz) {
    return f === 1 ? cx + 1 - px : f === 2 ? px - cx : f === 3 ? cy + 1 - py : f === 4 ? py - cy : f === 5 ? cz + 1 - pz : pz - cz;
  }
  /* the way out of a solid cell, written into o (depth, normal x, y, z, face code): 0 when the cell is open, 1 with a way
     out, 2 when buried. The face, in order of preference:
     1. pc, the face this corner pushed out of in the substep before, while that face is still open (a held contact keeps
        its normal);
     2. the face the point came in through, from its position the substep before (prev: [x, y, z], or null);
     3. the nearest open face.
     Without 1 and 2, a corner on a cell's side boundary falling onto a step top took the riser (depth 0) as its way out,
     and pushed sideways while nothing held it up: ships slid and tumbled down stepped slopes. */
  function penInto(solid, px, py, pz, o, prev, pc, allow = 126) {
    const cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
    if (!solid(cx, cy, cz)) return 0;
    let f = 0;
    if (pc && (allow >> pc & 1) && !solid(cx + FX[pc], cy + FY[pc], cz + FZ[pc])) f = pc;
    if (!f && prev) {
      let tmax = -1, best = 0, t;
      const ox = prev[0], oy = prev[1], oz = prev[2];
      if (ox < cx) { t = (cx - ox) / (px - ox); if (t > tmax) { tmax = t; best = 2; } } else if (ox > cx + 1) { t = (cx + 1 - ox) / (px - ox); if (t > tmax) { tmax = t; best = 1; } }
      if (oy < cy) { t = (cy - oy) / (py - oy); if (t > tmax) { tmax = t; best = 4; } } else if (oy > cy + 1) { t = (cy + 1 - oy) / (py - oy); if (t > tmax) { tmax = t; best = 3; } }
      if (oz < cz) { t = (cz - oz) / (pz - oz); if (t > tmax) { tmax = t; best = 6; } } else if (oz > cz + 1) { t = (cz + 1 - oz) / (pz - oz); if (t > tmax) { tmax = t; best = 5; } }
      if (best && (allow >> best & 1) && !solid(cx + FX[best], cy + FY[best], cz + FZ[best])) f = best;
    }
    if (!f) {
      let d = 2;
      for (let c = 1; c <= 6; c++) { const q = faceDepth(c, px, py, pz, cx, cy, cz); if (q < d && (allow >> c & 1) && !solid(cx + FX[c], cy + FY[c], cz + FZ[c])) { d = q; f = c; } }
      if (!f) { o[0] = 1; o[4] = 0; return 2; }
    }
    o[0] = faceDepth(f, px, py, pz, cx, cy, cz); o[1] = FX[f]; o[2] = FY[f]; o[3] = FZ[f]; o[4] = f; return 1;
  }
  const PO = new Float64Array(5), PV = new Float64Array(3);
  /* how far a point in a solid cell must move along the unit direction (ux,uy,uz) to reach an open cell; Infinity past max */
  function rayDepth(solid, px, py, pz, ux, uy, uz, max) {
    let cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz), t = 0;
    const sx = ux > 0 ? 1 : -1, sy = uy > 0 ? 1 : -1, sz = uz > 0 ? 1 : -1;
    for (let n = 0; n < 8; n++) {
      const tx = ux ? ((ux > 0 ? cx + 1 : cx) - px) / ux : Infinity, ty = uy ? ((uy > 0 ? cy + 1 : cy) - py) / uy : Infinity, tz = uz ? ((uz > 0 ? cz + 1 : cz) - pz) / uz : Infinity;
      if (tx <= ty && tx <= tz) { t = tx; cx += sx; } else if (ty <= tz) { t = ty; cy += sy; } else { t = tz; cz += sz; }
      if (t > max) return Infinity;
      if (!solid(cx, cy, cz)) return t;
    }
    return Infinity;
  }
  /* edge contacts: a corner inside one flat face of the ship, whose cell's way out points well away from that face's
     inward normal, is a step's edge pressing into the face. It pushes along the face's normal when the open air is that
     close (EDGE_MAX), so a ship resting on a staircase's step edges is held up, not pushed downhill by the risers. */
  const EDGE_DOT = 0.7, EDGE_MAX = 0.5;

  /* the terrain contacts of body b this substep, written to G (stride GS): corner index, r (the corner from the centre of
     mass) x y z, normal x y z, depth, face code (7: an edge contact, 0: buried). S holds the substep's state: position,
     velocity, spin, then the rotation matrix row by row. Keeps each corner's place in b.pp and forgets the held face of a
     corner out of contact (b.warm); step and the world step (world.mjs) share it. Returns the count. */
  const GS = 9;
  function terrainContacts(b, solid, S, edges, G) {
    const sh = b.sh, P = sh.P, np = P.length / 3, PP = b.pp, WS = b.warm;
    const px = S[0], py = S[1], pz = S[2], vx = S[3], vy = S[4], vz = S[5], wx = S[6], wy = S[7], wz = S[8];
    const r0 = S[9], r1 = S[10], r2 = S[11], r3 = S[12], r4 = S[13], r5 = S[14], r6 = S[15], r7 = S[16], r8 = S[17];
    let nc = 0;
    for (let i = 0; i < np; i++) {
      const lx = P[3 * i], ly = P[3 * i + 1], lz = P[3 * i + 2];
      const rx = r0 * lx + r1 * ly + r2 * lz, ry = r3 * lx + r4 * ly + r5 * lz, rz = r6 * lx + r7 * ly + r8 * lz;
      const wx0 = px + rx, wy0 = py + ry, wz0 = pz + rz;
      let pv = null; if (b.ppOk) { PV[0] = PP[3 * i]; PV[1] = PP[3 * i + 1]; PV[2] = PP[3 * i + 2]; pv = PV; }
      PP[3 * i] = wx0; PP[3 * i + 1] = wy0; PP[3 * i + 2] = wz0;                   /* where this corner was, for the next substep */
      const hit = penInto(solid, wx0, wy0, wz0, PO, pv, WS[4 * i + 3] > 0 && WS[4 * i + 3] < 7 ? WS[4 * i + 3] : 0);
      if (!hit) { if (WS[4 * i + 3] > 0) WS[4 * i + 3] = 0; continue; }
      let nx, ny, nz, code = 0;
      if (hit === 1) { nx = PO[1]; ny = PO[2]; nz = PO[3]; code = PO[4];
        if (edges && sh.flat[i]) {
          const ax = sh.NS[3 * i], ay = sh.NS[3 * i + 1], az = sh.NS[3 * i + 2];
          const ux = -(r0 * ax + r1 * ay + r2 * az), uy = -(r3 * ax + r4 * ay + r5 * az), uz = -(r6 * ax + r7 * ay + r8 * az);
          if (nx * ux + ny * uy + nz * uz < EDGE_DOT) {
            const dS = rayDepth(solid, wx0, wy0, wz0, ux, uy, uz, EDGE_MAX);
            if (dS <= EDGE_MAX) { nx = ux; ny = uy; nz = uz; PO[0] = dS; code = 7; }
          }
        } }
      else { const ux = vx + wy * rz - wz * ry, uy = vy + wz * rx - wx * rz, uz = vz + wx * ry - wy * rx, m = Math.hypot(ux, uy, uz);
        if (m > 1e-6) { nx = -ux / m; ny = -uy / m; nz = -uz / m; } else { nx = 0; ny = 1; nz = 0; } }
      const o = nc++ * GS;
      G[o] = i; G[o + 1] = rx; G[o + 2] = ry; G[o + 3] = rz; G[o + 4] = nx; G[o + 5] = ny; G[o + 6] = nz; G[o + 7] = PO[0]; G[o + 8] = code;
    }
    return nc;
  }
  const S = new Float64Array(18);

  /* one step of dt seconds. opts: g (gravity, blocks/s/s, negative down), e (restitution), mu (friction), iters, warm (warm
     starting), sleep (frames still before sleeping, 0 never), edges (edge contacts), split (split-impulse position
     correction), cone (friction in a cone, the default; false: a box, each tangent on its own) */
  function step(b, solid, dt, opts = {}) {
    const g = opts.g ?? -20, e = opts.e ?? 0, mu = opts.mu ?? 0.5, iters = opts.iters ?? 6, slop = 0.01, beta = 0.25;
    const sh = b.sh, P = sh.P, np = P.length / 3, im = 1 / sh.mass, Ii = sh.Iinv;
    if (b.asleep) { b.contacts = 0; b.substeps = 0; return b; }
    if (!b.cbuf || b.cbuf.length < np * CS) { b.cbuf = new Float64Array(np * CS); b.warm = new Float64Array(np * 4); b.cid = new Int32Array(np); b.pp = new Float64Array(np * 3); b.gbuf = new Float64Array(np * GS); b.ppOk = false; }
    const GB = b.gbuf, C = b.cbuf, WS = b.warm, CI = b.cid, PP = b.pp, warm = opts.warm ?? true, edges = opts.edges ?? true, split = opts.split ?? true, cone = opts.cone ?? true;
    let px = b.x.x, py = b.x.y, pz = b.x.z, vx = b.v.x, vy = b.v.y, vz = b.v.z, wx = b.w.x, wy = b.w.y, wz = b.w.z;
    let qw = b.q.w, qx = b.q.x, qy = b.q.y, qz = b.q.z;
    const speed = Math.hypot(vx, vy, vz) + Math.hypot(wx, wy, wz) * sh.radius;
    const n = Math.min(32, Math.max(1, Math.ceil(speed * dt / 0.25)));
    const h = dt / n, hs = b.hPrev ? h / b.hPrev : 1;          /* impulses scale with the substep: rescale last step's */
    b.hPrev = h;
    let touched = 0;
    for (let s = 0; s < n; s++) {
      vy += g * h;
      /* the rotation matrix of q, and the world inverse inertia R Iinv R^T */
      const xx = qx * qx, yy = qy * qy, zz = qz * qz, xy = qx * qy, xz = qx * qz, yz = qy * qz, wxq = qw * qx, wyq = qw * qy, wzq = qw * qz;
      const r0 = 1 - 2 * (yy + zz), r1 = 2 * (xy - wzq), r2 = 2 * (xz + wyq);
      const r3 = 2 * (xy + wzq), r4 = 1 - 2 * (xx + zz), r5 = 2 * (yz - wxq);
      const r6 = 2 * (xz - wyq), r7 = 2 * (yz + wxq), r8 = 1 - 2 * (xx + yy);
      const a0 = r0 * Ii[0] + r1 * Ii[3] + r2 * Ii[6], a1 = r0 * Ii[1] + r1 * Ii[4] + r2 * Ii[7], a2 = r0 * Ii[2] + r1 * Ii[5] + r2 * Ii[8];
      const a3 = r3 * Ii[0] + r4 * Ii[3] + r5 * Ii[6], a4 = r3 * Ii[1] + r4 * Ii[4] + r5 * Ii[7], a5 = r3 * Ii[2] + r4 * Ii[5] + r5 * Ii[8];
      const a6 = r6 * Ii[0] + r7 * Ii[3] + r8 * Ii[6], a7 = r6 * Ii[1] + r7 * Ii[4] + r8 * Ii[7], a8 = r6 * Ii[2] + r7 * Ii[5] + r8 * Ii[8];
      const W0 = a0 * r0 + a1 * r1 + a2 * r2, W1 = a0 * r3 + a1 * r4 + a2 * r5, W2 = a0 * r6 + a1 * r7 + a2 * r8;
      const W3 = a3 * r0 + a4 * r1 + a5 * r2, W4 = a3 * r3 + a4 * r4 + a5 * r5, W5 = a3 * r6 + a4 * r7 + a5 * r8;
      const W6 = a6 * r0 + a7 * r1 + a8 * r2, W7 = a6 * r3 + a7 * r4 + a8 * r5, W8 = a6 * r6 + a7 * r7 + a8 * r8;
      /* k along a: 1/m + a . ((Iw (r x a)) x r) */
      const km = (rx, ry, rz, ax, ay, az) => { const cx = ry * az - rz * ay, cy = rz * ax - rx * az, cz = rx * ay - ry * ax;
        const ix = W0 * cx + W1 * cy + W2 * cz, iy = W3 * cx + W4 * cy + W5 * cz, iz = W6 * cx + W7 * cy + W8 * cz;
        return im + ax * (iy * rz - iz * ry) + ay * (iz * rx - ix * rz) + az * (ix * ry - iy * rx); };
      /* the same across: an impulse along a, the point's speed along d (a and d at right angles, so no 1/m term) */
      const kx = (rx, ry, rz, ax, ay, az, dx, dy, dz) => { const cx = ry * az - rz * ay, cy = rz * ax - rx * az, cz = rx * ay - ry * ax;
        const ix = W0 * cx + W1 * cy + W2 * cz, iy = W3 * cx + W4 * cy + W5 * cz, iz = W6 * cx + W7 * cy + W8 * cz;
        return dx * (iy * rz - iz * ry) + dy * (iz * rx - ix * rz) + dz * (ix * ry - iy * rx); };
      S[0] = px; S[1] = py; S[2] = pz; S[3] = vx; S[4] = vy; S[5] = vz; S[6] = wx; S[7] = wy; S[8] = wz;
      S[9] = r0; S[10] = r1; S[11] = r2; S[12] = r3; S[13] = r4; S[14] = r5; S[15] = r6; S[16] = r7; S[17] = r8;
      const ng = terrainContacts(b, solid, S, edges, GB);
      let nc = 0;
      for (let k = 0; k < ng; k++) {
        const q = k * GS, i = GB[q], rx = GB[q + 1], ry = GB[q + 2], rz = GB[q + 3], nx = GB[q + 4], ny = GB[q + 5], nz = GB[q + 6], code = GB[q + 8];
        let tx, ty, tz;
        if (Math.abs(ny) < 0.9) { tx = -nz; ty = 0; tz = nx; } else { tx = 0; ty = nz; tz = -ny; }      /* n x up, or n x east */
        const tl = Math.hypot(tx, ty, tz); tx /= tl; ty /= tl; tz /= tl;
        const sx = ny * tz - nz * ty, sy = nz * tx - nx * tz, sz = nx * ty - ny * tx;
        const o = nc++ * CS;
        C[o] = rx; C[o + 1] = ry; C[o + 2] = rz; C[o + 3] = nx; C[o + 4] = ny; C[o + 5] = nz; C[o + 6] = GB[q + 7];
        C[o + 7] = km(rx, ry, rz, nx, ny, nz);
        C[o + 8] = tx; C[o + 9] = ty; C[o + 10] = tz; C[o + 11] = sx; C[o + 12] = sy; C[o + 13] = sz;
        C[o + 14] = km(rx, ry, rz, tx, ty, tz); C[o + 15] = km(rx, ry, rz, sx, sy, sz); C[o + 21] = kx(rx, ry, rz, tx, ty, tz, sx, sy, sz);
        C[o + 19] = (vx + wy * rz - wz * ry) * nx + (vy + wz * rx - wx * rz) * ny + (vz + wx * ry - wy * rx) * nz;
        /* warm start: the same corner against the same face as the substep before keeps its impulses */
        CI[nc - 1] = i;
        if (warm && code && WS[4 * i + 3] === code) { C[o + 16] = WS[4 * i] * hs; C[o + 17] = WS[4 * i + 1] * hs; C[o + 18] = WS[4 * i + 2] * hs; }
        else { C[o + 16] = 0; C[o + 17] = 0; C[o + 18] = 0; }
        WS[4 * i + 3] = -code;                                                      /* marked: written back after the solve */
      }
      for (let i = 0; i < np; i++) if (WS[4 * i + 3] > 0) WS[4 * i + 3] = 0;        /* a corner out of contact forgets */
      for (let c = 0; c < nc; c++) {
        const o = c * CS, i = CI[c]; WS[4 * i + 3] = -WS[4 * i + 3];
        const jn = C[o + 16], j1 = C[o + 17], j2 = C[o + 18];
        if (jn === 0 && j1 === 0 && j2 === 0) continue;
        const rx = C[o], ry = C[o + 1], rz = C[o + 2];
        const dx = C[o + 3] * jn + C[o + 8] * j1 + C[o + 11] * j2, dy = C[o + 4] * jn + C[o + 9] * j1 + C[o + 12] * j2, dz = C[o + 5] * jn + C[o + 10] * j1 + C[o + 13] * j2;
        vx += dx * im; vy += dy * im; vz += dz * im;
        const cx = ry * dz - rz * dy, cy = rz * dx - rx * dz, cz = rx * dy - ry * dx;
        wx += W0 * cx + W1 * cy + W2 * cz; wy += W3 * cx + W4 * cy + W5 * cz; wz += W6 * cx + W7 * cy + W8 * cz;
      }
      b.ppOk = true;
      if (nc > touched) touched = nc;
      /* split impulse: depth is pushed out through a pseudo-velocity (qv, qw) solved on its own and used for this substep's
         move only, never kept. Fed into the real velocity instead (Baumgarte, split false), the push out of a corner's depth
         stayed in the ship as speed: a ship held by one or two corners on a step edge was kicked over the edge each substep
         and rolled on down gentle stairs. */
      let qvx = 0, qvy = 0, qvz = 0, qwx = 0, qwy = 0, qwz = 0;
      if (split) for (let it = 0; it < iters; it++) for (let c = 0; c < nc; c++) {
        const o = c * CS, rx = C[o], ry = C[o + 1], rz = C[o + 2], nx = C[o + 3], ny = C[o + 4], nz = C[o + 5];
        if (it === 0) C[o + 20] = 0;
        const vn = (qvx + qwy * rz - qwz * ry) * nx + (qvy + qwz * rx - qwx * rz) * ny + (qvz + qwx * ry - qwy * rx) * nz;
        let j = (beta / h * Math.max(0, C[o + 6] - slop) - vn) / C[o + 7];
        const old = C[o + 20]; C[o + 20] = Math.max(0, old + j); j = C[o + 20] - old;
        if (j !== 0) { qvx += nx * j * im; qvy += ny * j * im; qvz += nz * j * im;
          const cx = (ry * nz - rz * ny) * j, cy = (rz * nx - rx * nz) * j, cz = (rx * ny - ry * nx) * j;
          qwx += W0 * cx + W1 * cy + W2 * cz; qwy += W3 * cx + W4 * cy + W5 * cz; qwz += W6 * cx + W7 * cy + W8 * cz; }
      }
      for (let it = 0; it < iters; it++) for (let c = 0; c < nc; c++) {
        const o = c * CS, rx = C[o], ry = C[o + 1], rz = C[o + 2];
        /* apply j along (dx,dy,dz) at r */
        const apply = (dx, dy, dz, j) => { vx += dx * j * im; vy += dy * j * im; vz += dz * j * im;
          const cx = (ry * dz - rz * dy) * j, cy = (rz * dx - rx * dz) * j, cz = (rx * dy - ry * dx) * j;
          wx += W0 * cx + W1 * cy + W2 * cz; wy += W3 * cx + W4 * cy + W5 * cz; wz += W6 * cx + W7 * cy + W8 * cz; };
        const nx = C[o + 3], ny = C[o + 4], nz = C[o + 5];
        let ux = vx + wy * rz - wz * ry, uy = vy + wz * rx - wx * rz, uz = vz + wx * ry - wy * rx;
        const vn = ux * nx + uy * ny + uz * nz;
        const target = Math.max(split ? 0 : beta / h * Math.max(0, C[o + 6] - slop), -e * Math.min(C[o + 19], 0));
        let j = (target - vn) / C[o + 7];
        const old = C[o + 16]; C[o + 16] = Math.max(0, old + j); j = C[o + 16] - old;
        if (j !== 0) apply(nx, ny, nz, j);
        /* friction on two fixed tangents. In a cone (cone): both impulses solved together, as one 2x2 system, then
           kept within mu times the normal impulse as one vector, so a slide meets the same friction in every direction. As
           a box, each tangent on its own within mu times the normal impulse: up to 1.41 times too much friction along a
           diagonal, and a slide turned towards the nearer tangent. */
        const lim = mu * C[o + 16];
        if (cone) {
          ux = vx + wy * rz - wz * ry; uy = vy + wz * rx - wx * rz; uz = vz + wx * ry - wy * rx;
          const v0 = ux * C[o + 8] + uy * C[o + 9] + uz * C[o + 10], v1 = ux * C[o + 11] + uy * C[o + 12] + uz * C[o + 13];
          const t0 = C[o + 17], t1 = C[o + 18], k0 = C[o + 14], k1 = C[o + 15], k01 = C[o + 21], det = k0 * k1 - k01 * k01;
          let a0, a1;
          if (det > 1e-12 * k0 * k1) { a0 = t0 - (k1 * v0 - k01 * v1) / det; a1 = t1 - (k0 * v1 - k01 * v0) / det; }
          else { a0 = t0 - v0 / k0; a1 = t1 - v1 / k1; }
          const m = Math.hypot(a0, a1); if (m > lim) { const f = m > 0 ? lim / m : 0; a0 *= f; a1 *= f; }
          C[o + 17] = a0; C[o + 18] = a1;
          if (a0 !== t0) apply(C[o + 8], C[o + 9], C[o + 10], a0 - t0);
          if (a1 !== t1) apply(C[o + 11], C[o + 12], C[o + 13], a1 - t1);
        } else for (let a = 0; a < 2; a++) {
          const t = o + 8 + 3 * a, dx = C[t], dy = C[t + 1], dz = C[t + 2];
          ux = vx + wy * rz - wz * ry; uy = vy + wz * rx - wx * rz; uz = vz + wx * ry - wy * rx;
          const vt = ux * dx + uy * dy + uz * dz;
          let jt = -vt / C[o + 14 + a]; const ot = C[o + 17 + a]; C[o + 17 + a] = Math.max(-lim, Math.min(lim, ot + jt)); jt = C[o + 17 + a] - ot;
          if (jt !== 0) apply(dx, dy, dz, jt);
        }
      }
      for (let c = 0; c < nc; c++) { const o = c * CS, i = CI[c]; WS[4 * i] = C[o + 16]; WS[4 * i + 1] = C[o + 17]; WS[4 * i + 2] = C[o + 18]; }
      px += (vx + qvx) * h; py += (vy + qvy) * h; pz += (vz + qvz) * h;
      /* q += h/2 (0,w) q */
      const ex = wx + qwx, ey = wy + qwy, ez = wz + qwz;
      const dw = -ex * qx - ey * qy - ez * qz, dx = ex * qw + ey * qz - ez * qy, dy = -ex * qz + ey * qw + ez * qx, dz = ex * qy - ey * qx + ez * qw;
      qw += 0.5 * h * dw; qx += 0.5 * h * dx; qy += 0.5 * h * dy; qz += 0.5 * h * dz;
      const qn = Math.hypot(qw, qx, qy, qz) || 1; qw /= qn; qx /= qn; qy /= qn; qz /= qn;
    }
    b.x = v3(px, py, pz); b.v = v3(vx, vy, vz); b.w = v3(wx, wy, wz); b.q = { w: qw, x: qx, y: qy, z: qz };
    b.contacts = touched; b.substeps = n;
    /* sleep: still (every point under SLEEP_V blocks/s) for SLEEP_FRAMES steps in a row. A sleeping body costs nothing
       until wake(b): the caller wakes it when something changes near it (a block edit, a push, another ship). */
    const sleepAfter = opts.sleep ?? SLEEP_FRAMES;
    if (sleepAfter > 0 && Math.hypot(vx, vy, vz) + Math.hypot(wx, wy, wz) * sh.radius < SLEEP_V) {
      if (++b.still >= sleepAfter) { b.asleep = true; b.v = v3(); b.w = v3(); }
    } else b.still = 0;
    return b;
  }
  const SLEEP_V = 0.05, SLEEP_FRAMES = 30;
  function wake(b) { b.asleep = false; b.still = 0; return b; }
  /* a block edit at cell (x, y, z): wake every sleeping ship in bodies whose box of cells, grown by a block, holds the
     cell (its centre, taken into ship space, within the box grown by 1 + sqrt(3)/2, so a turned ship counts too). A
     sleeper ignores the world, so the game calls this for each cell it places or breaks; in a world (worldStep) the
     ship's island wakes with it. Returns how many it woke. */
  const WAKE_PAD = 1 + Math.sqrt(3) / 2;
  function wakeAt(bodies, x, y, z) {
    let n = 0;
    for (const b of bodies) {
      if (!b.asleep) continue;
      const p = toShip(b, v3(x + 0.5, y + 0.5, z + 0.5)), lo = b.sh.lo, hi = b.sh.hi;
      if (p.x >= lo.x - WAKE_PAD && p.x <= hi.x + WAKE_PAD && p.y >= lo.y - WAKE_PAD && p.y <= hi.y + WAKE_PAD &&
        p.z >= lo.z - WAKE_PAD && p.z <= hi.z + WAKE_PAD) { wake(b); n++; }
    }
    return n;
  }

  /* the cells in pieces that touch face to face, the largest first (ties in the order their first cell comes); each piece
     keeps the cells' order */
  const N6P = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  function pieces(cells) {
    if (!cells.length) return [];
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const [i, j, k] of cells) { x0 = Math.min(x0, i); y0 = Math.min(y0, j); z0 = Math.min(z0, k); x1 = Math.max(x1, i); y1 = Math.max(y1, j); z1 = Math.max(z1, k); }
    const X = x1 - x0 + 1, Y = y1 - y0 + 1, id = new Int32Array(X * Y * (z1 - z0 + 1)).fill(-1);
    const at = (i, j, k) => (i - x0) + X * ((j - y0) + Y * (k - z0));
    cells.forEach(([i, j, k], n) => { id[at(i, j, k)] = n; });
    const lab = new Int32Array(cells.length).fill(-1); let np = 0;
    for (let s = 0; s < cells.length; s++) {
      if (lab[s] >= 0) continue; lab[s] = np; const st = [s];
      while (st.length) { const [i, j, k] = cells[st.pop()];
        for (const [a, b, c] of N6P) { const x = i + a, y = j + b, z = k + c;
          if (x < x0 || x > x1 || y < y0 || y > y1 || z < z0 || z > z1) continue;
          const m = id[at(x, y, z)]; if (m >= 0 && lab[m] < 0) { lab[m] = np; st.push(m); } } }
      np++;
    }
    const out = Array.from({ length: np }, () => []); cells.forEach((c, n) => out[lab[n]].push(c));
    return out.sort((p, q) => q.length - p.length);
  }

  /* a block placed or broken aboard: the ship's cells as they now are. The shape is rebuilt and the ship stays where it
     is: the position moves with the centre of mass, and the velocity becomes the new centre's, v + ω × Δ, with ω kept (the
     blocks that stay keep their speeds; a placed block is taken to move with the ship). The per-corner buffers start
     again, their corners being new, and the ship wakes. Returns Δ in ship space, or null when no cell is left (the caller
     drops the ship). In a world, call world.mjs's reshapeShip, which also moves the joint anchors and wakes the island.
     A ship broken in two moves on as one body here; world.mjs's reshapeShip splits it (pieces). */
  function reshape(b, cells) {
    if (!cells.length) return null;
    const sh = shape(cells), d = sub(sh.com, b.sh.com), dw = qrot(b.q, d), vw = cross(b.w, dw);
    b.x.x += dw.x; b.x.y += dw.y; b.x.z += dw.z; b.v.x += vw.x; b.v.y += vw.y; b.v.z += vw.z;
    b.sh = sh; b.cbuf = null; b.gbuf = null; wake(b);
    return d;
  }

  /* the ship as a block source for things aboard (the player in ship coordinates: the Floor Magnet's field). get answers the
     ship's grid only, so the game's own moveBody collides against the deck however the ship moves or turns. */
  function shipSource(sh, solidId, airId) {
    return { get: (x, y, z) => sh.solid(x, y, z) ? solidId : airId, set() {}, chunk: () => null };
  }
  /* ship grid coordinates to world and back */
  const toWorld = (b, p) => add(b.x, qrot(b.q, sub(p, b.sh.com)));
  const toShip = (b, p) => add(qrot(qconj(b.q), sub(p, b.x)), b.sh.com);
  return Object.freeze({ CS, EDGE_DOT, EDGE_MAX, GS, SLEEP_FRAMES, SLEEP_V, body, pen, penFrom, penInto, pieces, qaxis, qid, qrot, reshape, shape, shipSource, step, terrainContacts, toShip, toWorld, v3, wake, wakeAt, worldPoint });
})();
