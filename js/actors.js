// People and monsters: sculpted meshes (js/bodies.js) on a small skeleton, posed fresh every frame.
CAP.makeActors = () => {
  const R = CAP.R, T = CAP.T, G = CAP.Geo, X = CAP.Mesh, { clamp, lerp, smooth } = CAP.V, mul = CAP.M4.mul, PI = Math.PI;
  const L = (r, s, c, p) => R.mesh(new G().loft(r, s, c, [1, 1, 1], p)), ring = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const ball = ring(16, t => { const a = -PI / 2 + t * PI, r = Math.max(.004, Math.cos(a)); return [Math.sin(a), r, r]; });
  const M = {
    ball: L(ball, 24), box: R.mesh(new G().box(0, 0, 0, 1, 1, 1)), rod: L([[0, 1, 1], [1, 1, 1]], 16), flat: R.mesh(new G().quad([-.5, 0, .5], [.5, 0, .5], [.5, 0, -.5], [-.5, 0, -.5], [0, 1, 0])), card: R.mesh(new G().quad([-.5, -.5, 0], [.5, -.5, 0], [.5, .5, 0], [-.5, .5, 0], [0, 0, 1])),
    brim: L([[.004, .152, .168], [0, .158, .174], [.006, .16, .176], [.014, .15, .166], [.016, .1, .12]], 40), crown: L([[0, .096, .113], [.03, .095, .112], [.075, .089, .105], [.1, .08, .094], [.112, .06, .074], [.104, .03, .04], [.098, .004, .006]], 36), band: L([[.004, .0985, .1155], [.032, .0975, .1145]], 36, false), pill: L([[0, .083, .096], [.05, .081, .094], [.062, .074, .087], [.066, .05, .06], [.066, .004, .004]], 36),
    dome: L(ring(14, t => { const a = t * PI / 2, r = Math.max(.01, Math.cos(a)); return [Math.sin(a) * .115, .104 * r, .122 * r]; }), 36), petal: L([[0, .1, .1], [.35, .7, .7], [.75, 1, 1], [1, .8, .8], [.8, .35, .35], [.7, .05, .05]], 14), strand: L([[0, 1, 1], [-.5, .7, .7], [-1, .2, .2]], 7),
    glasses: (() => { const g = new G(); for (const s of [-1, 1]) { for (let i = 0; i < 20; i++) { const a = i / 20 * 2 * PI, b = (i + 1) / 20 * 2 * PI, P = q => [s * .0325 + Math.cos(q) * .0225, .073 + Math.sin(q) * .019, .1 - Math.abs(Math.cos(q) * s > 0 ? Math.cos(q) : 0) * .006]; g.tube(P(a), P(b), .0014, .0014, 6); } g.tube([s * .055, .078, .094], [s * .078, .08, .01], .0014, .0012, 6); } g.tube([-.011, .077, .1], [.011, .077, .1], .0014, .0014, 6); return R.mesh(g); })(),
  };
  const rgb = CAP.rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }, wh = [1, 1, 1];
  // ---- looks ----
  const pals = new WeakMap(), pal = d => { let p = pals.get(d); if (p) return p; const sk = (d.skin || (d.face ? d.face.skin : [200, 170, 150])).map(v => v / 255), top = rgb(d.top || '#333333'), c = [sk, top, rgb(d.bot || d.top || '#333333'), rgb(d.shirt || (d.tie === 'collar' ? '#e8e4d8' : '#cfc8b6')), rgb(d.accent || '#8a2a22'), rgb(d.shoe || '#17120f'), rgb(d.metal || '#b08a4a'), rgb(d.teeth || '#c4b594'), rgb(d.flesh || '#8c1f18'), rgb(d.hairC || '#1d1613'), sk.map((v, i) => v * [.84, .64, .6][i]), rgb(d.dark || '#050404'), rgb('#b9aa8c')]; p = new Float32Array(c.flat()); pals.set(d, p); return p; };
  const skinPal = (P, c) => { const q = P.slice(); q.set(c.map(v => v / 255), 0); return q; };
  const IRIS = [[.33, .2, .09], [.2, .3, .38], [.24, .33, .2], [.2, .12, .06]];
  // ---- skeleton ----
  const PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 2, 17, 2, 19], NB = 21;
  const Wm = Array.from({ length: NB }, () => null), bones = new Float32Array(NB * 16), hb = new Float32Array(64), handB = new Float32Array(64), st = new CAP.Stack();
  let eye = [0, 1.58, 1.78], measure = null, S = null; CAP.setEye = p => { eye = p; };
  const put = (dst, i, m, j) => { for (let k = 0; k < 12; k++) dst[i * 16 + k] = m[k]; for (let k = 0; k < 4; k++) dst[i * 16 + 12 + k] = m[12 + k] - m[k] * j[0] - m[4 + k] * j[1] - m[8 + k] * j[2]; };
  const lodOf = m => { if (R.depthPass || R.inRefl) return 1; const d = Math.hypot(m[12] - eye[0], m[13] + 1 - eye[1], m[14] - eye[2]); return d > (R.q.lod && !(CAP.Game && CAP.Game.G && CAP.Game.G.ins) ? 1.3 : 3.4) ? 1 : 0; };
  const sub = (name, b, lk, lod) => { const m = X[name]; if (!m || measure) return; R.skinned(m.l[lod], b, lk); };
  const thing = (mesh, m, tex, col, e = 0) => { if (!measure) R.draw(mesh, m, tex, col, e); };
  const P0 = {}; // empty pose
  const hand = (kind, m, s, curl, lk, lod, spread = 0) => { const J = X['m_' + kind].J, q = new CAP.Stack(); q.m = m.slice(); if (s < 0) q.s(-1, 1, 1); put(handB, 0, q.m, J[0]); const pm = q.m.slice(); q.t(...J[1]).rz(-curl * .8); put(handB, 1, q.m, J[1]); q.t(J[2][0] - J[1][0], J[2][1] - J[1][1], J[2][2] - J[1][2]).rz(-curl); put(handB, 2, q.m, J[2]); q.m = pm; q.t(...J[3]).rx(-spread * .5).rz(-curl * .4); put(handB, 3, q.m, J[3]); sub('m_' + kind, handB, lk, lod); };
  CAP.drawHand = (S0, kind, s, curl, c = {}) => { S = S0; hand(kind, S0.m, s, curl, { pal: pal(c), skin: [c.rot ?? 1, c.wet ?? .3, 0, .3] }, 0, .4); };

  const hats = { // head-space y of a hat band is about .125
    fedora(q, d) { const c = rgb(d.hatC || '#2a2622'); q.t(0, .118, -.008).rx(-.07); thing(M.brim, q.m, T.white, c); q.t(0, .006, 0); thing(M.crown, q.m, T.white, c); thing(M.band, q.m, T.white, rgb(d.accent)); }, pill(q, d) { const c = rgb(d.hatC); q.t(0, .142, -.012).rx(-.1); thing(M.pill, q.m, T.white, c); q.t(0, .002, 0).s(1.02, .2, 1.02); thing(M.pill, q.m, T.brass, wh); },
    hard(q, d) { q.t(0, .108, -.006).rx(-.06); q.push().s(1.06, 1.08, 1.08); thing(M.dome, q.m, T.white, rgb(d.hatC)); q.pop(); q.t(0, -.004, .012).s(.76, .6, .84); thing(M.brim, q.m, T.white, rgb(d.hatC)); }, cap(q, d) { q.t(0, .112, -.008); q.push().s(1, .72, 1); thing(M.dome, q.m, T.white, rgb(d.hatC)); q.pop(); thing(M.band, q.push().s(1.03, .7, 1.04).m, T.white, [.03, .03, .035]); q.pop(); q.t(0, .003, .088).rx(.22).s(.62, .5, .5); thing(M.brim, q.m, T.white, [.03, .03, .035]); },
    nurse(q) { q.t(0, .152, -.03).rx(-.5).s(.8, .9, .46); thing(M.pill, q.m, T.white, [.88, .9, .88]); }, beret(q, d) { q.t(.014, .13, -.012).rz(-.2).s(1.16, .62, 1.06); thing(M.dome, q.m, T.white, rgb(d.hatC)); },
  };
  const props = {
    case(q, d, up) { q.t(0, -.24, 0).rx(up); q.push().s(.1, .29, .42); thing(M.box, q.m, T.wood, rgb(d.propC || '#7a4a2c')); q.pop(); for (const z of [-.13, .13]) { q.push().t(0, .06, z).s(.106, .05, .035); thing(M.box, q.m, T.brass, wh); q.pop(); } q.t(0, .165, 0).s(.03, .035, .13); thing(M.box, q.m, T.dark, wh); },
    cane(q) { q.rx(.42).t(0, -.8, .02); q.push().s(.0105, .86, .0105); thing(M.rod, q.m, T.wood, [.7, .5, .4]); q.pop(); q.t(0, .86, 0).s(.022); thing(M.ball, q.m, T.brass, wh); },
    flowers(q, d) { q.t(-.02, -.05, .03).rx(-.9).rz(-.1); q.push().s(.028, .2, .028); thing(M.rod, q.m, T.white, [.2, .3, .16]); q.pop(); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? .055 : 0; q.push().t(Math.sin(a) * r, .17 + (i % 3) * .024, Math.cos(a) * r).rz(-Math.sin(a) * .5).rx(Math.cos(a) * .5).s(.034, .04, .034); thing(M.petal, q.m, T.white, rgb(d.accent)); q.pop(); } },
    bear(q) { const c = [.42, .29, .18]; q.t(0, -.13, .02); for (const [x, y, z, a, b, e] of [[0, 0, 0, .058, .074, .05], [0, .108, .004, .05, .046, .045], [.037, .146, 0, .017, .017, .01], [-.037, .146, 0, .017, .017, .01], [.05, .03, .02, .02, .045, .02], [-.05, .03, .02, .02, .045, .02], [.03, -.08, .025, .024, .045, .026], [-.03, -.08, .025, .024, .045, .026], [0, .098, .04, .02, .016, .016]]) { q.push().t(x, y, z).s(a, b, e); thing(M.ball, q.m, T.sheet, c); q.pop(); } for (const s of [-1, 1]) { q.push().t(s * .018, .118, .044).s(.006); thing(M.ball, q.m, T.white, [.01, .01, .01]); q.pop(); } },
    mop(q) { q.rx(.3).t(0, -.8, .02); q.push().s(.012, 1.6, .012); thing(M.rod, q.m, T.wood, [.9, .8, .6]); q.pop(); for (let i = 0; i < 16; i++) { q.push().rz(Math.sin(i * 2.4) * .5).rx(Math.cos(i * 2.4) * .5).s(.013, .2, .013); thing(M.strand, q.m, T.white, [.5, .48, .42]); q.pop(); } },
  };

  /* c = { body, head, hair, hands, eyes, d, look } what it is made of;  p = pose */
  const BARE = { gown: 1, gaunt: 1, crawl: 1, flay: 1, dummy: 1, thread: 1, many: 1 };
  const figure = (c, p) => {
    const mesh = X['b_' + c.body], J = mesh.J, d = c.d, k = (d.h || 1.72) / (J[4][1] + .195), t = p.t || 0, a = p.amt || 0, ph = p.ph || 0, base = pal(d), pl = p.skin ? skinPal(base, p.skin) : base, rot = p.rot ?? d.rot ?? 0, look = { pal: pl, skin: [rot, d.wet || 0, 0, 0], tint: p.tint }, ab = c.ab ?? .36, la = c.armL || 1, lg = c.legL || 1;
    S.push(); S.s(k * (c.thin || 1), k, k * (c.thin || 1)); const hsk = [rot, d.wet || 0, 0, .3], lod = lodOf(S.m), crouch = p.crouch || 0, legLen = (J[11][1] - J[13][1]) * lg, cr = crouch ? Math.acos(clamp(1 - crouch / legLen, -1, 1)) : 0, grow = (lg - 1) * (J[11][1] - J[13][1]);
    S.t(0, grow - crouch - Math.abs(Math.cos(ph)) * .018 * a, 0); const root = S.m, brea = Math.sin(t * 1.6 + (d.seed || 0)) * .012 * (p.still ? 0 : 1);
    const bone = (i, rf, len = 1, ax = 0) => { const pa = PAR[i], j = J[i], o = pa < 0 ? [0, 0, 0] : J[pa]; st.m = (pa < 0 ? root : Wm[pa]).slice(); const f = Wm.len && Wm.len[pa] || 1; st.t((j[0] - o[0]) * f, (j[1] - o[1]) * f, (j[2] - o[2]) * f); rf && rf(st); Wm[i] = st.m; if (len !== 1) { Wm.len[i] = len; st.m = st.m.slice(); st.rz(ax); st.s(1, len, 1); st.rz(-ax); } put(bones, i, st.m, j); };
    Wm.len = {}; const lean = p.lean || 0, L0 = lean * (p.look ?? .8), roll = p.roll || 0, hy = p.hy || 0, hp = p.hp || 0, w0 = Math.sin(ph);
    bone(0, q => { q.ry(-w0 * .07 * a).rz(p.sway || 0); if (p.pelvis) q.rx(p.pelvis); }); bone(1, q => q.rx(lean * .5).ry(w0 * .06 * a)); bone(2, q => q.rx(lean * .5 + brea).ry(w0 * .08 * a).rz(-(p.sway || 0) * .5)); bone(3, q => q.rx(-L0 * .5 + hp * .4).ry(hy * .4).rz(roll * .45)); bone(4, q => q.ry(hy * .6).rz(roll * .55).rx(-L0 * .5 + hp * .6));
    for (const [s, A] of [[1, 5], [-1, 8]]) {
      const w = Math.sin(ph + (s < 0 ? PI : 0)), rc = p.reach || 0, fl = (p.flail || 0) * Math.sin(t * 17 + s * 2), hold = s > 0 && d.prop && !p.empty ? (d.prop === 'case' ? 0 : .5) : 0, sw = s > 0 && d.prop ? .35 : 1; let ax = -w * .48 * a * sw - rc * 1.32 + fl * .5 - (p.up || 0) * 2.5 + (p.back || 0), sp = .09 + (p.spread || 0) + rc * .04, be = -.2 - a * .28 * sw - hold * 1.1 - rc * (p.elbow ?? .3) - (p.up || 0) * .4, bz = 0; if (p.arms) ({ ax = ax, sp = sp, be = be, bz = bz } = p.arms(s, w));
      bone(A, q => q.rx(ax).rz(-s * (ab - sp)), la, s * ab); bone(A + 1, q => q.rz(s * ab).rx(be).rz(-s * bz).rz(-s * ab), la, s * ab);
      const x = J[A + 2], y = J[A + 1]; st.m = Wm[A + 1].slice(); st.t((x[0] - y[0]) * la, (x[1] - y[1]) * la, (x[2] - y[2]) * la).rz(s * ab); if (p.wrist) p.wrist(st, s); put(bones, A + 2, st.m, x); const hm = st.m.slice(); const hd = c.hands || 'hand'; if (hd !== 'none') { const hl = d.glove ? { ...look, skin: hsk, pal: (() => { const q = pl.slice(); q.set(rgb(d.glove), 0); return q; })() } : { ...look, skin: hsk }; const n = c.handS || 1; st.s(n); hand(hd, st.m, s, p.curl ?? (hold || (s > 0 && d.prop) ? 1.0 : hd === 'hand' ? .32 : .22 + .2 * Math.sin(t * 3 + s)), hl, lod); }
      if (s > 0 && d.prop && !p.empty && props[d.prop]) { const q = new CAP.Stack(); q.m = hm; q.t(-.012, -.095, .0); props[d.prop](q, d, -(ax + be)); }
    }
    for (const [s, A] of [[1, 11], [-1, 14]]) { const q0 = ph + (s < 0 ? 0 : PI), w = Math.sin(q0), kn = a * (.1 + .8 * Math.max(0, Math.sin(q0 + 2.2))) + cr * 2; let hx = -w * .5 * a - cr, hz = 0, kx = kn, kz = 0; if (p.legs) ({ hx, hz, kx, kz } = p.legs(s, w)); bone(A, q => q.rx(hx).rz(s * hz), lg, 0); bone(A + 1, q => q.rx(kx).rz(-s * kz), lg, 0); bone(A + 2, q => q.rx(p.legs ? .8 : w * .5 * a - kn * .35 + (cr ? -cr * .3 : 0))); }
    if (J[17]) for (const [s, A] of [[1, 17], [-1, 19]]) { const f = Math.sin(t * 3.1 + s * 2) * .25 + (p.flail || 0) * Math.sin(t * 13 + s) * .4; bone(A, q => q.rx(-(p.reach || 0) * .9 + f).rz(s * f * .5)); bone(A + 1, q => q.rx(-(p.reach || 0) * .4 - .3 + f)); const o = mesh.w = mesh.w || [[.1, -.28, .16], [-.1, -.28, .16]], e = o[s > 0 ? 0 : 1]; st.m = Wm[A + 1].slice(); st.t(...e).rz(s * .3).rx(-.45); hand('claw', st.m, s, .3 + f, look, lod); }
    sub('b_' + c.body, bones, look, lod); for (const it of c.items || []) sub('i_' + it, bones, look, lod);
    if (c.badge) { st.m = Wm[2].slice(); st.t(.075, .16, .135).rx(-.1).s(.034, .044, .008); thing(M.box, st.m, T.brass, wh); }
    // head, jaw and hair
    const hs = (d.hs || 1), jaw = p.jaw || 0, str = p.stretch || c.stretch || 1, j4 = J[4]; const headAt = (H, hd, hair, look2, jw, eyes, o = {}) => {
      const n = o.neck || H, ch = o.chest || n; for (let i = 0; i < 16; i++) { hb[i] = H[i]; hb[32 + i] = n[i]; hb[48 + i] = ch[i]; } const q = new CAP.Stack(); q.m = H.slice(); q.t(0, .028, .012).rx(jw).t(0, -.028, -.012); hb.set(q.m, 16); sub('h_' + hd, hb, look2, lod); if (hair) sub('r_' + hair, hb, { ...look2, skin: [look2.skin[0], look2.skin[1], 0, 0], clip: -9 }, lod);
      if (measure && !measure.p) { q.m = H.slice(); q.t(0, .06, .07); measure.p = [q.m[12], q.m[13], q.m[14]]; }
      if (eyes && !measure && !R.depthPass) for (const s of [-1, 1]) { q.m = H.slice(); if (eyes === 'paint') { q.t(s * .0262, .083, .0815); q.ry(s * .22).s(.0134, .0188, .0095); R.eye(M.ball, q.m, wh, [0, 0, p.glow ?? .12, 1]); continue; }
        if (eyes === 'glint') { q.t(s * .033, .073, .0735).s(.0042); thing(M.ball, q.m, T.white, (c.glint || [5, 4.2, 2.6]).map(v => v * (p.glint ?? 1)), 1); continue; }
        q.t(s * .0315, .0745, .0742); let gy = p.gx || 0, gx = p.gy || 0; if (p.track !== 0) { const m = q.m, v = [eye[0] - m[12], eye[1] - m[13], eye[2] - m[14]], l = [0, 4, 8].map(e => (m[e] * v[0] + m[e + 1] * v[1] + m[e + 2] * v[2])), tr = p.track ?? 1, lim = eyes === 'human' ? .5 : .62; gy = lerp(gy, clamp(Math.atan2(l[0], Math.max(.01, l[2])), -lim, lim), tr); gx = lerp(gx, clamp(-Math.atan2(l[1], Math.hypot(l[0], l[2])), -.4, .4), tr); } if (eyes === 'dead') { gy += s * .16; gx -= .08; }
        q.ry(gy).rx(gx).s(.01255); R.eye(M.ball, q.m, IRIS[(d.face && d.face.seed || 1) % 4], [eyes === 'milk' ? -1 : (p.pupil ?? .42), p.black || 0, p.eyeGlow || 0, 0], 1); } };
    st.m = Wm[4].slice(); st.s(hs / (c.thin || 1), hs * str, hs / (c.thin || 1)); const H = st.m.slice(), neckM = Wm[3].slice(), chestM = Wm[2].slice(); { const f = (m, i) => { st.m = m; st.t(j4[0] - J[i][0], j4[1] - J[i][1], j4[2] - J[i][2]); return st.m; }; f(neckM, 3); f(chestM, 2); }
    const hl = { ...look, skin: [rot, d.wet || 0, p.stub ?? (d.fem || d.h < 1.3 || c.head[0] !== 'm' ? 0 : d.face && d.face.beard ? 1.5 : .55), (c.hair && !['wire', 'thin', 'waves', 'veil'].includes(c.hair) ? 2 : 1) + (/^([mf]\d|kid)$/.test(c.head) ? .25 : 0)], clip: BARE[c.body] ? -9 : -.1 }; headAt(H, c.head, c.hair, hl, jaw, c.eyes, { neck: neckM, chest: chestM });
    if (d.hat && !p.noHat && hats[d.hat]) { const q = new CAP.Stack(); q.m = H.slice(); q.s(c.hatS || 1.04); hats[d.hat](q, d); } if (d.face && d.face.glasses && !p.noHat) { const q = new CAP.Stack(); q.m = H.slice(); thing(M.glasses, q.m, T.dark, wh); if (d.face.glasses > 1) for (const s of [-1, 1]) { const m = q.m.slice(); q.push().t(s * .0325, .073, .0985).s(.021, .0178, .003); thing(M.ball, q.m, T.white, [.012, .012, .014]); q.pop(); } }
    if (p.heads) p.heads.forEach((h, i) => { st.m = Wm[2].slice(); const o = J[2]; st.t(h.at[0] - o[0], J[0][1] + h.at[1] - o[1], h.at[2] - o[2]).rz(h.r + Math.sin(t * (2.3 + i) + i * 9) * .12).ry(h.y + Math.sin(t * 1.3 + i * 4) * .2).rx(h.x || 0).s(.93); const m = st.m; headAt(m, h.head, h.hair, { ...hl, pal: h.pal || (h.pal = skinPal(pl, h.skin)) }, (h.jaw || 0) * (.6 + .4 * Math.sin(t * 7 + i)), h.eyes); });
    S.pop();
  };

  const dog = (d, p) => { const J = X.b_dog.J, pl = pal({ ...d, skin: [90, 70, 50] }), look = { pal: d._p || (d._p = pl), skin: [0, 0, 0, 0] }, a = p.amt || 0, ph = p.ph || 0, t = p.t || 0; S.push(); S.s(1.12); S.t(0, Math.abs(Math.sin(ph)) * .02 * a, 0); const lod = lodOf(S.m), root = S.m, set = (i, pm, pj, rf) => { st.m = pm.slice(); st.t(J[i][0] - pj[0], J[i][1] - pj[1], J[i][2] - pj[2]); rf && rf(st); put(bones, i, st.m, J[i]); return st.m; }, O = [0, 0, 0];
    const b = set(0, root, O), ch = set(1, b, J[0]), g = p.growl ? 1 : 0, h = set(2, ch, J[1], q => q.ry(p.hy || 0).rx(g ? .28 : Math.sin(t * 1.1) * .06).rz(Math.sin(t * .6) * .08)); set(3, h, J[2], q => q.rx(g ? .16 + Math.sin(t * 31) * .03 : .13 + Math.sin(t * 8) * .06)); set(4, b, J[0], q => q.rz(0).ry(g ? 0 : Math.sin(t * 10) * .5).rx(g ? 1.1 : 0));
    for (const i of [5, 7, 9, 11]) { const f = i > 8, w = Math.sin(ph + (f ? PI : 0) + (i % 4 === 1 ? 0 : PI)), m = set(i, f ? b : ch, f ? J[0] : J[1], q => q.rx(-w * .55 * a)); set(i + 1, m, J[i], q => q.rx((f ? .5 : -.3) * a * Math.max(0, w) + .02)); }
    sub('b_dog', bones, look, lod); sub('i_dogcollar', bones, look, lod); if (!R.depthPass && !measure) for (const s of [-1, 1]) { st.m = h.slice(); st.t(s * .031 - J[2][0], .653 - J[2][1], .3505 - J[2][2]).s(.0104); R.eye(M.ball, st.m, [.3, .18, .06], [.8, p.black ? 1 : 0, p.black ? .3 : g ? .25 : .02, 0]); } if (measure) { st.m = h.slice(); st.t(0, 0, .1); measure.p = [st.m[12], st.m[13], st.m[14]]; } S.pop(); };

  // ---- casting ----
  const FEM = ['f1', 'f2', 'f3'], MAL = ['m1', 'm2', 'm3'], cast = new WeakMap();
  const person = d => { let c = cast.get(d); if (c) return c; const kid = d.h < 1.3, low = d.low, body = kid ? 'child' : low === 'gown' ? 'gown' : low === 'skirt' ? 'dress' : low === 'coat' ? 'coat' : d.shirt ? 'suit' : 'work', f = body === 'dress' || body === 'gown', sd = d.face.seed || 1, sfx = kid ? 'K' : f ? 'F' : 'M', it = { tie: ['tie'], bow: ['bow'], scarf: ['scarf' + sfx], apron: ['apron' + (f ? 'F' : 'M')], sash: ['sash' + (f ? 'F' : 'M')] }[d.tie] || []; const old = d.face.old; c = { d, body, items: it, head: kid ? 'kid' : d.fem ? FEM[sd % 3] : MAL[(old ? 2 : sd) % 3], hair: d.hair === 'short' && sd % 3 === 2 ? 'thin' : d.hair, eyes: 'human', badge: d.badge }; cast.set(d, c); return c; };
  // fixed wardrobe for the monsters: d = colours and size, the rest = which sculpts
  const W = {
    bent: { body: 'dress', head: 'dead', hair: 'bob', eyes: 'milk', d: { h: 1.7, fem: true, top: '#4d4038', bot: '#2f2926', hairC: '#15100d', accent: '#5a1a1a', skin: [150, 146, 134], rot: 1 } },
    many: { body: 'many', head: 'hollow', eyes: null, d: { h: 1.98, top: '#2a2928', bot: '#1c1b1c', skin: [158, 146, 134], rot: 1 } },
    long: { body: 'gaunt', head: 'blank', hands: 'claw', eyes: null, armL: 1.12, d: { h: 2.28, bot: '#141316', skin: [176, 170, 160], rot: .8, dark: '#120404' } },
    crawler: { body: 'crawl', head: 'maw', hair: 'veil', hands: 'claw', eyes: 'milk', d: { h: 1.74, skin: [150, 142, 134], hairC: '#070607', rot: 1, wet: .5 } },
    still: { body: 'dummy', head: 'dummy', eyes: null, d: { h: 1.8, fem: true, top: '#cfc8b8', skin: [196, 186, 166] } },
    smiler: { body: 'coat', head: 'grin', hair: 'short', items: ['tie'], eyes: 'human', d: { h: 1.84, top: '#39412f', bot: '#24241f', hairC: '#140e0a', shirt: '#b8b2a0', accent: '#8a6a2a', skin: [196, 170, 150], rot: .22, face: { seed: 1 } } },
    runner: { body: 'flay', head: 'flay', hands: 'raw', eyes: 'dead', armL: 1.12, d: { h: 1.78, skin: [150, 50, 40], flesh: '#8c241c', wet: .55, rot: 1, face: { seed: 1 } } },
    caller: { body: 'coat', head: 'blank', hands: 'claw', eyes: 'glint', d: { h: 2.06, top: '#050506', bot: '#040405', shirt: '#050506', skin: [9, 9, 10], shoe: '#020202', metal: '#080808', dark: '#000000' } },
    drowned: { body: 'gown', head: 'hollow', hair: 'veil', hands: 'claw', eyes: 'glint', glint: [.5, .8, .75], handS: .85, d: { h: 1.72, fem: true, top: '#8fa89c', skin: [118, 142, 140], hairC: '#050707', rot: 1, wet: 1 } },
    backward: { body: 'girl', head: 'maw', hair: 'long', eyes: 'milk', d: { h: 1.26, hs: 1.2, fem: true, top: '#93803a', bot: '#93803a', hairC: '#2a1b10', shirt: '#d6d0c0', accent: '#7a2020', skin: [186, 172, 152], rot: .8 } },
    porter: { body: 'suit', head: 'porter', eyes: null, armL: 1.1, d: { h: 2.0, top: '#5c1218', bot: '#100e12', shirt: '#d8d2c2', hat: 'pill', hatC: '#5c1218', accent: '#c79d57', glove: '#d8d2c2', skin: [190, 180, 164], shoe: '#050405', rot: .3 } },
    rider: { body: 'crawl', head: 'hollow', hair: 'veil', hands: 'claw', eyes: 'glint', glint: [3, 1.2, .5], armL: 1.15, d: { h: 1.76, skin: [128, 120, 120], hairC: '#050506', rot: 1, wet: .4 } },
    tall: { body: 'dummy', head: 'blank', hands: 'spike', eyes: null, armL: 1.78, legL: 1.3, thin: .84, handS: 1.5, d: { h: 2.3, top: '#000000', skin: [2, 2, 3], shoe: '#000000', dark: '#000000' } },
    portrait: { body: 'robe', head: 'portrait', hair: 'waves', eyes: 'paint', stretch: 1.36, hands: 'hand', d: { h: 1.92, fem: true, top: '#1a1512', bot: '#1a1512', hairC: '#0c0806', skin: [176, 164, 138], rot: .15 } },
    waver: { body: 'thread', head: 'mask', hair: 'wire', hands: 'claw', handS: .95, eyes: null, d: { h: 2.16, hs: 1.22, top: '#0a0807', hairC: '#0b0807', skin: [214, 204, 176], dark: '#000000' } },
  }; CAP.WARDROBE = W;
  const crowd = [{ at: [-.2, .56, .05], r: .55, y: -.35, head: 'dead', skin: [160, 148, 134], eyes: 'dead', jaw: .35 }, { at: [.21, .56, .05], r: -.6, y: .35, head: 'f2', skin: [168, 156, 140], eyes: 'milk', jaw: .5, hair: 'thin' }, { at: [-.05, .42, .17], r: .2, y: 0, x: .1, head: 'maw', skin: [150, 134, 124], eyes: 'milk', jaw: .4 }, { at: [.1, .29, .15], r: -.4, y: .1, x: .2, head: 'm2', skin: [160, 142, 126], eyes: 'dead', jaw: .7 }];
  const twitch = (t, s) => { const k = Math.sin(t * 2.3 + s) * Math.sin(t * 5.7 + s * 2); return k > .55 ? Math.sin(t * 46) * .35 * (k - .55) * 2 : 0; };
  const allFours = { pelvis: PI / 2 - .16, arms: (s, w) => ({ ax: -PI / 2 + .1 + w * .42, sp: 1.22 + w * .1, be: 0, bz: 1.05 }), legs: (s, w) => ({ hx: -PI / 2 - .1 - w * .4, hz: .95, kx: .35, kz: 1.1 }), hp: -1.15, curl: .15, wrist: (q, s) => q.rx(-.9) };

  // a = { kind, d, ph, amt, t, z, ... }  S0 stands at the actor's feet facing its heading
  CAP.drawActor = (a, S0, o = {}) => {
    S = S0; const t = a.t || 0, near = a.near || 0, b = { ph: a.ph || 0, amt: a.amt || 0, t, hy: a.hy || 0, hp: a.hp || 0, roll: a.roll || 0, lean: a.lean || 0, tint: o.tint, jaw: a.jaw || 0, track: a.track }, w = W[a.kind], c = w; if (a.jaw && !a.d) b.jaw = a.jaw;
    S.push(); S.t(a.x || 0, a.y || 0, a.z || 0); S.ry(a.rot || 0);
    switch (a.kind) {
      case 'person': {
        const d = a.d; if (d.dog) { dog(d, { ...b, growl: a.growl, black: a.blackEyes }); break; } const c = person(d);
        const gx = Math.sin(t * .9 + (d.seed || 0)) > .2 ? .22 * Math.sin(Math.floor(t * .8 + (d.seed || 0)) * 2.7) : 0, gaze = { track: a.stareLock ? 1 : a.track ?? 0, gx, gy: Math.sin(Math.floor(t * .6) * 1.9) * .08 };
        if (a.reveal > .001) { // the face stops pretending: jaw first, then everything else
          const k = smooth(a.reveal), late = smooth((a.reveal - .3) / .7), sh = Math.sin(t * 57) * .07 * k; figure({ ...c, head: a.reveal > .34 ? 'maw' : c.head, eyes: a.reveal > .34 ? 'milk' : 'human', hands: a.reveal > .4 ? 'claw' : 'hand', armL: 1 + .55 * late }, { ...b, track: 1, lean: .5 * late + (b.lean || 0), look: 1.05, reach: Math.max(a.reach || 0, .85 * late), spread: .16 * late, elbow: .5, rot: clamp(k * 1.2), black: a.reveal > .1 ? 1 : 0, jaw: a.reveal > .34 ? .2 + .75 * late + sh : 1.6 * k, stretch: 1 + .22 * late, roll: (b.roll || 0) + Math.sin(t * 9) * .16 * k + sh * 2 + a.reveal * .5 * (d.seed > 4 ? 1 : -1) * (1 - late * .5), hy: b.hy + sh, noHat: a.reveal > .34, empty: k > .3 }); break;
        }
        figure(c, { ...b, ...gaze, black: a.blackEyes ? 1 : 0, eyeGlow: (a.shine || 0) * 26, pupil: a.shine ? .2 : undefined, up: a.up || 0, reach: a.reach || 0, jaw: b.jaw + (a.talk ? Math.max(0, Math.sin(t * 14)) * .16 : 0) }); break;
      }
      case 'returned': { const d = a.d, c = person(d); figure({ ...c, eyes: 'human' }, { ...b, amt: b.amt * .8, roll: .42 + twitch(t, 2), lean: .2, rot: 1, skin: [138, 134, 130], black: 1, jaw: .35 + .5 * near + twitch(t, 1), reach: near * .7, noHat: true, empty: true, curl: .6 }); break; }
      case 'scare': { const c = W[a.as], j = Math.sin(t * 61); figure({ ...c, armL: Math.min(1.25, c.armL || 1), legL: 1 }, { ...b, ph: 0, amt: 0, lean: .55, look: 1.2, reach: 1, elbow: .9, spread: .12, jaw: (['tall', 'portrait', 'waver', 'porter', 'still', 'long', 'caller', 'smiler'].includes(a.as) ? .3 : .95) + j * .1, roll: j * .1 + Math.sin(t * 17) * .16, hy: Math.sin(t * 43) * .07, pupil: .12, track: 1, glint: 1.6, glow: .5, stretch: (c.stretch || 1) + (a.grow || 0) * .25, heads: a.as === 'many' ? crowd : null, noHat: a.as !== 'porter' }); break; }
      case 'bent': figure(c, { ...b, roll: 1.3 + twitch(t, 1), lean: .12, sway: -.12, hy: .2, jaw: .25 + near * .5, reach: near * .6, curl: .7 }); break;
      case 'many': figure(c, { ...b, lean: .55, look: 1, reach: .55, heads: crowd, crouch: .1, spread: .22, flail: .3, roll: twitch(t, 4) - .1, jaw: .6 }); break;
      case 'long': figure(c, { ...b, amt: b.amt * .8, lean: .42 + near * .55, look: 1.12, crouch: near * .3, reach: near * .75, spread: near * .3, elbow: .8, roll: Math.sin(t * .9) * .3, jaw: near * .5, curl: .25 + .3 * near }); break;
      case 'crawler': S.t(0, 2.72, 0); S.rz(PI); S.t(0, -.5, -.35); figure(c, { ...b, ...allFours, amt: 1, roll: PI * .0 + Math.sin(t * 9) * .12, hy: Math.sin(t * 2.3) * .3, jaw: .45 + .3 * Math.sin(t * 11) }); break;
      case 'still': { const q = a.pose || 0; figure(c, { ...b, amt: .9 * (near < .98 ? 1 : .4), ph: q, roll: Math.sin(q * 3) * .5, reach: near * .9, elbow: -.1 + Math.sin(q * 5) * .3, hy: Math.sin(q * 7) * .4 * (1 - near), t: q, still: 1, curl: .1 }); break; }
      case 'smiler': figure(c, { ...b, amt: b.amt * .9, roll: near * .32, lean: near * .16, jaw: smooth(near * 1.3 - .3) * .62, pupil: lerp(.5, .13, near), black: 0, reach: near > .85 ? (near - .85) * 4 : 0 }); break;
      case 'runner': figure(c, { ...b, amt: 1.65, lean: .55, look: 1.1, reach: .9, elbow: .1, flail: 1.1, roll: Math.sin(t * 31) * .22, jaw: .7 + .25 * Math.sin(t * 23), pupil: .16 }); break;
      case 'caller': figure(c, { ...b, roll: .14 * Math.sin(t), lean: near * .35, look: 1, reach: near * .8, glint: 1 }); break;
      case 'drowned': figure(c, { ...b, amt: b.amt * .6, lean: .26, look: .4, reach: near * .85, roll: .24 + twitch(t, 5), jaw: .55 * near, glint: near }); break;
      case 'backward': S.ry(PI); figure(c, { ...b, ph: -b.ph, hy: PI * smooth(near * 1.4 - .3), jaw: smooth(near * 1.6 - .7) * .8, curl: .5, back: near * .5 }); break;
      case 'porter': figure(c, { ...b, amt: b.amt * .7, roll: (a.roll || 0) + near * .12, reach: a.reach || near * .55, curl: .15, still: 1 }); break;
      case 'rider': S.t(0, 1.0, 0); S.rz(PI); figure(c, { ...b, hp: -.75, reach: 1, spread: .25, flail: .5, jaw: .7 + .2 * Math.sin(t * 13), glint: 1, elbow: .1 }); break;
      case 'tall': figure(c, { ...b, amt: b.amt * .42, lean: near * .62, look: 1.25, crouch: near * .42, reach: near * .55, spread: .06 + near * .2, roll: .1 + Math.sin(t * .7) * .12, still: 1, elbow: .3 }); break;
      case 'portrait': figure(c, { ...b, amt: 0, lean: .1 + near * .3, look: .9, roll: -.12 + Math.sin(t * .55) * .1 + near * .22, hy: Math.sin(t * .4) * .12, glow: .1 + near * .35, reach: near > .7 ? (near - .7) * 2.2 : 0, elbow: .9, stretch: 1.36 + near * .22, curl: .5 }); break;
      case 'waver': { const u = a.wave || 0; figure(c, { ...b, amt: b.amt * .8, roll: -.16 + twitch(t, 3) * .6, lean: near * .3, look: 1, sway: Math.sin(t * .8) * .03, arms: (s, w) => s > 0 ? { ax: -.25 - 1.0 * near * (1 - u), sp: lerp(.12, 2.5 + Math.sin(t * 6.5) * .13, u), be: -.35 * (1 - u) - .15, bz: -.35 * u + Math.sin(t * 6.5 + .7) * .32 * u } : { ax: -w * .4 * b.amt - near * 1.2, sp: .14, be: -.25, bz: 0 }, curl: .12 }); break; }
    }
    S.pop();
  };
  // Where an actor's face ends up for a given pose, so a jump scare can fill the frame with it.
  CAP.measureHead = a => { measure = {}; try { CAP.drawActor({ ...a, x: 0, y: 0, z: 0 }, new CAP.Stack()); } finally { const p = measure.p; measure = null; return p || [0, 1.5, 0]; } };
  CAP.M = M;
};
