// Rules, pacing and set pieces. Everything here advances by dt, so it can be simulated without drawing.
CAP.makeGame = () => {
  const W = CAP.World, T = CAP.T, A = CAP.A, { lerp, clamp, smooth, damp } = CAP.V, PI = Math.PI, SL = W.SLOTS, ORD = W.ORDER;
  const Game = { G: null, opts: { flash: true }, time: 0, look: [0, 0], attract: { theme: 'hotel', kind: null, seed: 4, note: 0 } };
  let G; const HEAVY = CAP.CLUES.weight ? 'Too heavy' : 'Too full', UI = () => CAP.UI, say = (t, k, d) => UI().say(t, k, d);
  const MINP = { human: 0, group: 0, chase: .1, bent: 0, many: .12, smiler: .18, backward: .24, crawler: .26, runner: .1, long: .3, late: .22, caller: .34, still: .38, drowned: .3, porter: .2, mimic: .1, double: .36, returned: .45, false: .58, empty: .1, turner: .16, tall: .3, portrait: .28, waver: .24 }; Game.MINP = MINP; Game.POOL = ['bent', 'chase', 'many', 'turner', 'smiler', 'late', 'mimic', 'long', 'caller', 'crawler', 'waver', 'still', 'drowned', 'tall', 'portrait', 'backward', 'porter', 'double', 'returned'];

  const buildPlan = (mode, r, base, chunk) => {
    let cards = []; for (const [k, n] of Object.entries(mode.deck)) for (let i = 0; i < n; i++) cards.push(k);
    if (mode.endless) { const pool = Game.POOL; for (let i = 0; i < 4; i++) cards.push(r.pick(pool.slice(0, 4 + chunk * 4))); }
    r.shuffle(cards); const N = cards.length, plan = [], seq = mode.script || ['human']; let prev = '';
    for (let k = 0; k < N; k++) {
      const p = mode.endless ? Math.min(1, chunk * .3 + k / N * .4 + .2) : k / N; let i = -1; if (k < seq.length && !(mode.endless && chunk)) i = cards.indexOf(seq[k]);
      if (i < 0) i = cards.findIndex(c => MINP[c] <= p && c !== prev); if (i < 0) i = cards.findIndex(c => c !== prev); if (i < 0) i = 0;
      const type = prev = cards.splice(i, 1)[0], nT = mode.themes.length; const th = type === 'false' ? 'false' : type === 'drowned' ? 'flood' : mode.themes[mode.endless ? (chunk * 4 + Math.floor(k / 2)) % nT : Math.min(nT - 1, Math.floor(p * nT))];
      plan.push({ type, theme: th, seed: r.int(1, 9999), note: r.chance(.42) ? r.int(0, T.writings.length - 1) : null, floor: mode.endless ? base - k * 3 - r.int(1, 3) : Math.max(2, Math.round(mode.top - 1 - (k + r() * .6) * (mode.top - 3) / N)) });
    }
    if (!mode.endless) for (let k = 1; k < N; k++) if (plan[k].floor >= plan[k - 1].floor) plan[k].floor = plan[k - 1].floor - 1;
    if (mode.every) { let last = ''; for (let k = 1; k < N; k++) plan[k].event = last = r.pick(mode.events.filter(e => e !== last)); }
    const ev = mode.every ? [] : mode.endless ? r.shuffle(['brake', 'hatch', 'dark', 'pry', 'stow', 'phone']).slice(0, 2 + Math.min(2, chunk)) : r.shuffle(mode.events.slice()); ev.forEach((e, j) => { plan[Math.min(N - 1, 2 + Math.floor((j + .6) * (N - 3) / ev.length))].event = e; });
    plan.push({ type: 'home', theme: 'lobby', seed: 5, note: null, floor: mode.endless ? base - N * 3 - 4 : 1, event: mode.fakes && mode.level > 1 && !mode.endless ? 'dark' : null, home: true }); return plan;
  };

  Game.start = (key, seedIn) => {
    const S = CAP.Save, base0 = CAP.MODES[key], ch = base0.daily ? 'none' : S.charm(), mode = { ...base0, limit: base0.limit + (ch === 'weight' ? 150 : 0), tells: base0.tells + (ch === 'photo' ? 1 : 0) }, dt = new Date(), day = dt.getFullYear() * 10000 + (dt.getMonth() + 1) * 100 + dt.getDate(), seed = seedIn ?? (mode.daily ? day : (Math.random() * 1e9) | 0), r = CAP.rng(seed);
    G = Game.G = { key, mode, r, day, used: new Set(), idx: 0, aboard: [], vis: [], met: [], stains: [], phase: 'ride', rt: 0, rd: 5, from: mode.endless ? 0 : mode.top, cy: -7, doors: 0, turn: 0, yaw: 0, ins: null, ev: null, jam: null, feedT: 0, chunk: 0, scroll: 0, shake: 0, cabin: 1, red: 0, dip: 0, flick: 0, denied: 0, purged: 0, bank: 0, stopsDone: 0, told: {}, grace: mode.grace || 0, porter: 0, pitch: 0, press: 0, hands: null, acc: 0, stepT: 0, over: 0, charm: ch, bell: 2, hold: 0, hints: mode.hints + (ch === 'candle' ? 1 : 0), clue: { id: 0, n: 0 }, fresh: new Set(), base: mode }; for (const k of mode.no) G.used.add(k); if (mode.rules) setRule(true);
    G.plan = buildPlan(mode, r, 0, 0); W.setCorridor(G.plan[0].theme, G.plan[0].seed, G.plan[0].note); UI().reset(G);
    if (mode.vip) { const p = CAP.makePerson(r, G.used, mode.vip), i = freeSlot(), s = SL[i]; Object.assign(p, { vip: true, type: 'human', slot: i, x: s[0], z: s[1], rot: PI, floor: mode.top, since: 0 }); G.aboard.push(p); G.met.push(p); }
    A.power(true); return G;
  };
  Game.quit = () => { G = Game.G = null; }; Game.adopt = g => { G = Game.G = g; }; // a ride with its own rules (js/quick.js) borrows the lift
  const setRule = first => { const k = G.r.pick(Object.keys(CAP.CLUES).filter(q => q !== G.rule)); G.rule = k; G.ruleText = CAP.CLUES[k].name + ' test'; G.mode = { ...G.mode, clues: [k] }; const lg = first ? null : lodger(); if (lg) { lg.tells = {}; lg.kg = lg.kg0; lg.bpm = lg.bpm0; if (lg.acc !== lg.acc0) { lg.acc = lg.acc0; lg.d = { ...lg.d, accent: CAP.ACC[lg.acc] }; } fail(lg, [k]); } if (!first) setTimeoutG(.9, () => { A.chime(); say(`New rule: the ${CAP.CLUES[k].name.toLowerCase()} test. ${CAP.CLUES[k].text}`, 'hint', 6); }); };
  const stop = () => G.plan[G.idx], humans = () => G.aboard.filter(p => !p.mimic && !p.leaving), lodger = () => G.aboard.find(p => p.mimic && !p.leaving), perk = id => G.aboard.some(p => p.role === id && !p.mimic && !p.leaving);
  Game.humans = humans; Game.load = () => G.aboard.reduce((s, p) => s + p.kg, 0) + G.vis.reduce((s, p) => s + (p.boarding ? p.kg : 0), 0); Game.count = () => G.aboard.filter(p => !p.stow).length;
  const victims = (n, all = humans()) => { const h = G.r.shuffle(all.slice()); h.sort((a, b) => (a.vip ? 1 : 0) - (b.vip ? 1 : 0)); return h.slice(0, n); };
  const note = k => CAP.Save.note(k); const flag = (p, s) => { p.status = s; };
  // the red lamp is never wrong: it is lit exactly when a fake has boarded and the doors have shut behind it
  Game.lodger = lodger; Game.lamp = () => !G || !G.mode.fakes && !lodger() ? 'none' : !G.mode.alarm ? 'broken' : lodger() && G.stopsDone > lodger().since ? 'fake' : 'clear';
  const nm = p => `${p.name}, ${p.label}`, nextNo = () => { for (let i = 1; ; i++) if (!G.aboard.some(p => p.no === i)) return i; };

  // ---- visitors ----
  const person = (z, speed, o = {}) => { const p = CAP.makePerson(G.r, G.used); Object.assign(p, { type: 'human', z, speed, x: G.r.range(-.25, .25), rot: 0, ph: 0, floor: stop().floor }, o); G.met.push(p); G.vis.push(p); return p; };
  const recolour = p => { p.acc = G.r.pick(Object.keys(CAP.ACC).filter(k => k !== p.acc0)); p.d = { ...p.d, accent: CAP.ACC[p.acc] }; };
  const fail = (p, list) => { for (const k of list) { p.tells[k] = 1; if (k === 'weight') p.kg = G.r.pick([0, 0, 187, 214]); if (k === 'pulse') p.bpm = 0; if (k === 'colour' && G.stopsDone > (p.since ?? 99)) recolour(p); } p.mirrorHide = G.r.chance(.5); };
  const mimicise = (p, n) => { p.mimic = true; p.kg0 = p.kg; p.bpm0 = p.bpm; p.tells = {}; fail(p, G.r.shuffle(G.mode.clues.slice()).slice(0, n)); return p; };
  // a fake is never a child, a dog or anyone whose word you rely on
  const TRUE = ['child', 'dog', 'nurse', 'blind'], fakePerson = (z, sp) => { const add = TRUE.filter(k => !G.used.has(k)); add.forEach(k => G.used.add(k)); const p = person(z, sp); add.forEach(k => G.used.delete(k)); return TRUE.includes(p.role) ? null : mimicise(p, G.mode.tells); };
  // what this passenger fails, in words. Empty for every real person
  Game.fails = p => p.mimic ? [...Object.keys(p.tells).filter(k => CAP.CLUES[k] && (k !== 'colour' || p.acc !== p.acc0)), ...(p.stow ? ['norecord'] : [])] : [];
  const monster = (kind, z, speed, o = {}) => { if (!CAP.Save.data.notes[kind]) G.fresh.add(kind); const m = { type: 'mon', kind, z, speed: speed * G.mode.speed, x: 0, rot: 0, ph: 0, t: G.r() * 9, ...o }; G.vis.push(m); note(kind); return m; };
  const arrive = {
    human() { person(-8, 1.5); }, group() { person(-6.5, 1.5); person(-9.6, 1.5, { x: .4 }); }, empty() { },
    mimic() { if (lodger() || !fakePerson(-8, 1.5)) { if (!G.vis.length) person(-8, 1.5); } },
    double() { if (lodger()) return arrive.human(); const o = G.aboard.filter(p => !p.d.dog && !p.mimic && !p.vip); if (!o.length) return arrive.human(); const s = G.r.pick(o), p = person(-8, 1.4); const id = p.id; Object.assign(p, { ...s, id, x: 0, z: -8, rot: 0, ph: 0, path: null, marked: false, tells: {}, speed: 1.4, type: 'human', floor: stop().floor, double: true, slot: undefined, walk: null, front: false, checked: false, clear: false, no: 0, twin: s.id }); s.twin = p.id; mimicise(p, G.mode.tells); p.blackEyes = false; },
    chase() { const h = person(-8.5, 2.9, { run: 1 }); const tb = 8.8 / 2.9, v = 4.4 * G.mode.speed; monster('runner', -(v * (tb + G.mode.margin)), 4.4); },
    crawler() { person(-8, 1.6); const v = 2.5 * G.mode.speed; monster('crawler', -(v * (8.3 / 1.6 + G.mode.margin + .2)), 2.5, { noShadow: true }); },
    late() { person(-22, 3.7, { run: 1, voice: 1 }); G.voiceT = .9; }, caller() { monster('caller', -.9, 0, { hidden: true, timer: 6.2 / G.mode.speed, noShadow: true }); G.voiceT = .9; },
    bent() { monster('bent', -8, 1.2); }, many() { monster('many', -15, 2.7); }, smiler() { monster('smiler', -8.5, 1.4); }, long() { monster('long', -13.5, 2.2); }, backward() { monster('backward', -8, 1.25); }, runner() { monster('runner', -19, 4.2); },
    still() { monster('still', -11, 0, { flickT: 1.3, pose: 1 }); }, drowned() { monster('drowned', -11, 1.6, { y: -1.75, hidden: true, noShadow: true }); },
    porter() { G.porter++; monster('porter', [-15, -10, -6.5][Math.min(2, G.porter - 1)], 0, { flickT: 3.4 / G.mode.speed }); },
    // looks human all the way to the doors
    turner() { const p = CAP.makePerson(G.r, new Set(G.aboard.map(q => q.role).concat('dog', 'child')), null); Object.assign(p, { type: 'mon', kind: 'person', turner: 1, z: -8, speed: 1.5, x: G.r.range(-.2, .2), rot: 0, ph: 0, stareLock: 1, mute: 1, noShadow: G.r.chance(.5) }); G.vis.push(p); if (!CAP.Save.data.notes.turner) G.fresh.add('turner'); if (G.charm === 'bell' && G.bell > 0) setTimeoutG(1.6, () => ring()); return p; },
    tall() { person(-9, 1.55); const v = 16.6 / (9.3 / 1.55 + G.mode.margin); monster('tall', -17, v / G.mode.speed, { mute: 1 }); },
    portrait() { person(-18, 2.3); const s = G.r.pick([-1, 1]); monster('portrait', -9, 8.7 / (18.3 / 2.3 + G.mode.margin) / G.mode.speed, { mute: 1, x: s * .7, side: s }); },
    waver() { person(-7.5, 1.5); monster('waver', -9.5, 0, { wt: 0, wave: 1, x: .55 }); },
    returned() { const l = G.met.filter(p => !p.mimic && !p.d.dog && ['shut', 'out', 'false'].includes(p.status) && !p.back); if (!l.length) return arrive[G.r.pick(['bent', 'long', 'smiler'])](); const p = G.r.pick(l); p.back = true; monster('returned', -9, 1.35, { d: p.d, who: p }); },
    false() { note('false'); G.falseT = 2.1; G.falseN = 0; G.fresh.add('false'); }, home() { },
  };
  const freeSlot = () => ORD.find(i => !G.aboard.some(p => p.slot === i) && !G.vis.some(p => p.slot === i)) ?? 0;
  const board = p => {
    p.slot = freeSlot(); const s = SL[p.slot], side = s[0] >= 0 ? 1 : -1; p.walk = [[side * .7, .5], [side * 1.12, 1.5], [side * 1.15, 2.3], s.slice()]; p.boarding = false; G.vis.splice(G.vis.indexOf(p), 1); G.aboard.push(p); p.since = G.stopsDone; p.inT = 0; A.count(true); UI().weight(p.kg); G.countFlash = 1; G.lastGood = G.pt;
    p.no = nextNo(); if (p.mimic) { G.feedT = 0; if (G.charm === 'bell' && G.bell > 0) ring(); }
    say(`Number ${p.no}: ${nm(p)}.${p.perk ? ' ' + p.perk : ''}`, p.perk ? 'perk' : 'sys', p.perk ? 4.5 : 3); if (p.mimic && perk('blind')) bubbleFrom('blind', `Number ${p.no} has no footsteps.`);
  };
  const ring = () => { G.bell--; A.bell(); say('(the desk bell in your pocket rings)', 'perk', 3); };
  const bubbleFrom = (role, text) => { const p = G.aboard.find(q => q.role === role); if (p) UI().bubble(p, text, 3.6); };
  const walkTo = (a, tx, tz, sp, dt) => { const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz), s = sp * dt; stride(a, sp, dt); a.rot += wrap(Math.atan2(dx, dz) - a.rot) * Math.min(1, dt * 9); if (d <= s) { a.x = tx; a.z = tz; return true; } a.x += dx / d * s; a.z += dz / d * s; return false; };
  const wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
  const stride = (a, sp, dt, mute) => { const o = a.ph || 0; a.ph = o + sp * dt * (a.d && a.d.h < 1.3 ? 5.4 : sp > 2 ? 3.1 : 3.9); a.amt = damp(a.amt || 0, clamp(sp / 1.5, .4, 1.45), 8, dt); if (!mute && !a.mute && Math.floor(a.ph / PI) !== Math.floor(o / PI)) { const d = Math.abs(a.z - 1.7); A.step(clamp(.5 / (1 + d * .28), .03, .4), clamp(a.x * .5, -.6, .6), W.cor.th.water && a.z < 0 ? 1 : a.kind === 'crawler' || a.kind === 'still' ? 2 : 0); } };
  const idle = (a, dt) => { a.amt = damp(a.amt || 0, 0, 8, dt); };

  // ---- consequences ----
  const take = (p, how) => { if (p.vip) G.vipLost = p; const i = G.aboard.indexOf(p); if (i >= 0) G.aboard.splice(i, 1); flag(p, how); G.stains.push({ x: p.x, z: p.z, r: G.r() * 6, s: .6 + G.r() * .5 }); if (G.stains.length > 9) G.stains.shift(); G.countFlash = -1; if (G.ins && G.ins.p === p) G.ins = null; };
  const breach = (mon) => {
    if (G.phase === 'breach' || G.phase === 'end') return; if (G.charm === 'salt' && !G.salted) { G.salted = 1; G.jam = null; G.ev = null; mon.hidden = false; A.scream(.6); A.slam(); G.shake = 1.2; G.doors = 0; G.vis = G.vis.filter(v => v !== mon); say('The salt holds. It will not hold twice.', 'perk', 4); if (G.phase !== 'ride') { for (const v of G.vis) if (v.type === 'human') v.shutAt = 1; depart(); } return; }
    if (mon.turner) note('turner'); let v = [], g = G.aboard.find(p => p.role === 'guard' && !p.mimic); const hs = victims(99); if (g) { v = [g]; } else v = hs.slice(0, G.mode.bite);
    const dead = !hs.length && !(G.grace-- > 0); G.jam = null; G.ev = null; G.ins = null; G.phase = 'breach'; G.turn = 0; G.br = { t: 0, mon, v, guard: !!g, dead, turned: G.yaw > .5 }; mon.hidden = false; A.hit(); setTimeoutG(.2, () => A.scream(1)); G.shake = 1; UI().clear();
  };
  const die = (mon, why) => { const nt = CAP.NOTES[mon.turner ? 'turner' : mon.mimic ? 'mimic' : mon.kind]; if (nt) why += ' Next time: ' + nt[2][0].toLowerCase() + nt[2].slice(1); G.phase = 'breach'; G.ev = null; G.jam = null; G.ins = null; G.br = { t: 0, mon, v: [], dead: true, why, turned: G.yaw > .5 }; mon.hidden = false; A.hit(); setTimeoutG(.2, () => A.scream(1)); G.shake = 1; UI().clear(); };
  const finish = (won, why) => { G.phase = 'end'; G.endT = 0; const saved = G.met.filter(p => p.status === 'saved'), out = G.met.filter(p => p.status === 'escaped'); for (const p of G.met) if (!p.status) p.status = won ? 'left' : 'lost'; G.result = { won, why, saved: saved.length, humans: G.met.filter(p => !p.mimic).length, escaped: out.length, purged: G.purged, denied: G.denied, floor: G.floor, stops: G.stopsDone }; const vp = G.met.find(p => p.vip); if (vp && won && vp.status !== 'saved') { won = G.result.won = false; G.result.why = `${vp.name} never reached the street.`; } G.result.vip = !!(vp && vp.status === 'saved'); G.result.score = Math.max(0, (G.result.vip ? 500 : 0) + saved.length * 100 + G.purged * 150 + G.denied * 20 - out.length * 200 + (G.mode.endless ? G.stopsDone * 25 : 0)); CAP.Save.result(G); if (won && !out.length) A.win(); UI().end(G); };
  const MN = m => m.revealing !== undefined ? 'The fake' : CAP.NOTES[m.turner ? 'turner' : m.kind] ? CAP.NOTES[m.turner ? 'turner' : m.kind][0] : 'It';
  const depart = () => {
    for (const p of G.vis) if (p.type === 'human' && !p.status) flag(p, p.shutAt ? 'shut' : p.status || 'shut'); else if (p.type === 'mon' && !p.beat) { G.denied++; if (p.turner) { note('turner'); CAP.Save.stat('turner', 1); } }
    G.stopsDone++; G.from = stop().floor; G.idx++; if (G.idx >= G.plan.length) { G.chunk++; const c = G.chunk; G.mode = { ...G.mode, speed: 1 + .09 * c, margin: Math.max(1, 1.9 - .18 * c), feed: Math.max(18, 36 - 2.5 * c), jam: 9 + c }; G.plan = buildPlan(G.mode, G.r, G.from, G.chunk); G.idx = 0; }
    if (G.mode.endless && G.idx === 0) { const add = Object.keys(CAP.CLUES).find(k => !G.mode.clues.includes(k)); if (add) { G.mode = { ...G.mode, clues: [...G.mode.clues, add] }; setTimeoutG(1.1, () => { A.chime(); say(`New test from here down: ${CAP.CLUES[add].name.toLowerCase()}. ${CAP.CLUES[add].text}`, 'hint', 6); }); } G.hints++; }
    if (G.mode.rules && G.stopsDone % 3 === 0 && !stop().home) setRule();
    G.lampOut = null; G.phase = 'ride'; G.hold = 0; G.pt = 0; G.rt = 0; G.depart = true; G.rd = stop().home ? (G.mode.endless ? 10 : 13) : G.mode.ride * (stop().event ? 1.1 : 1); G.falseT = null; G.over = 0; G.voiceT = null; G.witness = Math.max(0, (G.witness || 0));
    if (stop().home) { say(G.mode.endless ? 'A safe landing is next. Everyone gets off there.' : 'Floor 1 is next. Leave any fake behind in the lift.', 'hint', 5); }
    const lg = lodger(); if (lg) { if (lg.tells.colour && lg.acc === lg.acc0) recolour(lg); if (G.stopsDone === lg.since + 1) { for (const p of G.aboard) p.checked = false; if (G.mode.alarm) { A.alarm(); say('The lamp is red. One of your passengers is a fake.', 'alarm', 4.5); } } }
    if (perk('nurse')) { const p = G.r.pick([...humans().filter(q => !q.clear && q.role !== 'nurse'), null].slice(0, -1)); if (p) p.clear = true; }
  };
  const closeDoors = () => {
    if (G.phase !== 'open') return;
    if (G.falseT != null) { // call back anyone who has not reached the doors yet
      G.falseT = 1e9; const back = G.aboard.filter(p => p.falseGo && p.z > .5); back.forEach(p => { p.leaving = false; p.falseGo = 0; p.walk = [[(p.x >= 0 ? 1 : -1) * 1.15, 2.3], SL[p.slot].slice()]; }); if (back.length) UI().bubble(back[0], 'Wait. This is not it.', 2.5);
    }
    if (G.aboard.some(p => p.leaving) || G.vis.some(p => p.leaving && p.z > -.7)) { if (!G.queued) { say('The doors will shut when the doorway is clear.', 'sys', 1.8); A.buzz(); } G.queued = true; return; }
    G.queued = false;
    if (Game.load() > G.mode.limit || Game.count() > 12) { A.alarm(); G.press = 1; if (!G.over) { G.over = 7; say(`${HEAVY}. Somebody has to get off before the lift will move.`, 'alarm', 4.5); } return; }
    A.click(); A.door(); G.press = 1; G.phase = 'closing'; G.pt = 0; for (const v of G.vis) { if (v.kind === 'waver' && v.wave > .45) { v.rush = 1; A.scream(.6); G.flick = .4; } if (v.turner) { v.turning = 0; v.far = v.z < -2.6; } } for (const p of G.vis) if (p.type === 'human' && !p.status && !p.leaving && p.z > -1.5) p.dash = true;
  };
  const closed = () => {
    G.doors = 0; const inn = G.vis.find(v => v.turner && v.z > -.3); if (inn) return breach(inn); const m = G.vis.filter(v => v.type === 'mon' && !v.hidden && v.kind !== 'porter' && v.z > -1.25).sort((a, b) => b.z - a.z)[0];
    if (m) { m.z = -.5; G.phase = 'jam'; G.pt = 0; startJam(m); return; } depart();
  };
  const startJam = m => { G.jam = { mon: m, n: 0, need: Math.round(G.mode.jam * (perk('engineer') ? .65 : 1) * (G.charm === 'wedge' && !G.wedged ? .5 : 1)), t: 0, max: G.mode.aid > 2 ? 5.5 : 4.4, force: 1, look: m.kind === 'person' ? null : { skin: (CAP.WARDROBE[m.kind] || CAP.WARDROBE.runner).d.skin, rot: 1 } }; if (G.charm === 'wedge' && !G.wedged) { G.wedged = 1; say('The iron wedge bites.', 'perk', 2.5); } A.slam(); A.scream(.5); G.shake = .8; G.turn = 0; G.ins = null; };
  const jamTick = (dt, done, fail) => { const j = G.jam; j.t += dt; j.n = Math.max(0, j.n - dt * 1.1); j.force = 1 + j.t * .3; G.doors = damp(G.doors, clamp(.17 - j.n / j.need * .13 + j.t * .008, .02, .24), 12, dt); G.shake = Math.max(G.shake, .25); if (j.n >= j.need) { G.doors = 0; A.slam(); A.scream(.45); G.shake = .9; j.mon.beat = false; G.jam = null; done(); } else if (j.t > j.max) { G.jam = null; fail(j.mon); } };

  // ---- lift set pieces ----
  const events = {
    // whoever is on the line always tells the truth
    phone: {
      start(e) { e.n = 0; e.next = 0; say('(the telephone is ringing)', 'fx', 3); },
      tick(e, dt) { e.t += dt; if (e.t > e.next && e.n < 3) { e.n++; e.next += 1.7; A.phone(false); } if (e.t > 5.2) { G.ev = null; } },
      press(e) { if (e.t < .3) return; G.ev = null; A.click(); A.voice(1.1, 7, .06); say('"' + Game.ahead() + '"', 'perk', 5.5); },
    },
    stow: { start() { G.ev = null; if (lodger()) return; let p = null; const add = TRUE.filter(k => !G.used.has(k)); add.forEach(k => G.used.add(k)); p = CAP.makePerson(G.r, G.used); add.forEach(k => G.used.delete(k)); if (TRUE.includes(p.role) || G.aboard.length > 10) return; Object.assign(p, { stow: true, floor: null, since: G.stopsDone - 1, slot: freeSlot(), type: 'human', no: nextNo() }); mimicise(p, 1); if (p.tells.colour && p.acc === p.acc0) recolour(p); const s = SL[p.slot]; p.x = s[0]; p.z = s[1]; p.rot = PI; G.aboard.push(p); G.met.push(p); G.feedT = 0; G.dip = .9; for (const q of G.aboard) q.checked = false; A.power(false); say('The lift just got heavier. Somebody is aboard who never came through the doors.', 'alarm', 5.5); } },
    brake: {
      start(e) { e.ph = 0; e.sp = G.mode.aid > 2 ? 1.9 : 2.1 + G.mode.level * .16; e.miss = 0; e.c = G.r.range(.3, .7); e.w = (G.mode.aid > 2 ? .3 : .24) * (perk('engineer') ? 1.5 : 1); A.snap(); G.shake = 1; G.red = 1; G.turn = 0; G.ins = null; say('The cable has snapped.', 'alarm', 3); },
      tick(e, dt) { e.t += dt; e.ph += dt * e.sp; e.pos = .5 + .5 * Math.sin(e.ph); G.shake = Math.max(G.shake, .35 + e.t * .03); if (e.t > 10) events.brake.crash(e); },
      press(e) { if (Math.abs(e.pos - e.c) < e.w / 2) { A.brake(true); G.shake = 1.3; G.ev = null; say('It holds.', 'sys', 2); G.redOut = 1; } else { e.miss++; A.brake(false); G.shake = 1; e.sp *= 1.14; if (e.miss >= 3) events.brake.crash(e); } },
      crash() { A.slam(); A.thud(2); G.shake = 2; G.dip = 1.2; const v = victims(G.mode.level < 3 ? 1 : 2); v.forEach(p => take(p, 'fall')); if (v.length) { A.count(false); say(`The lift hits hard. ${v.map(p => p.name).join(' and ')} did not get up.`, 'alarm', 4); } else say('The lift hits hard and stops.', 'alarm', 3); G.ev = null; G.redOut = 1; },
    },
    hatch: {
      start(e) { e.grip = 1; e.open = 0; e.pulls = [1.9, 4.2, 6.3].map(t => t + G.r.range(-.2, .3)); e.hold = false; G.turn = 0; G.ins = null; A.thud(1.6); G.shake = .7; note('rider'); say('Something is on the roof.', 'alarm', 3); },
      tick(e, dt) { const o = e.t; e.t += dt; const pull = e.pulls.find(p => e.t > p && e.t < p + 1.35); for (const p of e.pulls) { if (o < p - .6 && e.t >= p - .6) A.creak(); if (o < p && e.t >= p) { A.thud(1.3); A.growl(.25); } } e.pull = !!pull; const up = e.hold && e.grip > 0 && !e.slip; if (up) e.grip -= dt * .4; else e.grip = Math.min(1, e.grip + dt * .55); if (e.grip <= 0) { e.slip = .8; e.grip = .02; } if (e.slip) e.slip = Math.max(0, e.slip - dt); if (pull) { G.shake = Math.max(G.shake, .3); e.open += dt * (up ? -.6 : perk('engineer') ? .8 : 1.25); } else e.open -= dt * .5; e.open = clamp(e.open);
        if (e.open >= 1) { const h = humans(); if (!h.length) { if (G.grace-- <= 0) return die({ kind: 'rider', type: 'mon' }, 'The hatch came open.'); } else { const p = victims(1)[0]; take(p, 'taken'); A.scream(.9); A.count(false); say(`${p.name} went up through the hatch.`, 'alarm', 4); } G.dip = 1.3; G.shake = 1; G.ev = null; } else if (e.t > 8.3) { G.ev = null; A.slam(); say('It lets go.', 'sys', 2); } },
    },
    // the lights fail. Turning round is what you want to do: only a fake's eyes shine
    dark: {
      start(e) { e.dur = 7 * (perk('priest') ? 1.6 : 1); e.next = 2; e.looked = false; G.ins = null; A.power(false); say('The lights are out.', 'alarm', 2.5); },
      tick(e, dt) { e.t += dt; if (G.yaw > .6) e.looked = true; const lg = lodger(); if (lg) lg.shine = clamp((e.t - .5) * 2); if (e.t > e.next && e.t < e.dur - 1) { e.next += 2.1; lg ? A.whisper(4) : A.creak(); } if (e.t > e.dur) { if (lg) lg.shine = 0; CAP.Save.stat('dark', 1); G.ev = null; A.power(true); const hs = humans().filter(p => !p.walk); if (lg && !e.looked && !lg.marked && G.mode.level > 1 && hs.length && !stop().home) feedOn(lg, hs); else say(lg ? 'The lights are back.' : e.looked ? 'No eyes in the dark. Everyone here is a person.' : 'The lights are back.', 'sys', 3); } },
    },
    pry: { start(e) { e.t = 0; G.turn = 0; G.ins = null; say('Something in the shaft is pulling the doors open.', 'alarm', 3); startJam({ kind: 'runner', type: 'mon', x: 0, z: -.5, t: 0 }); e.mon = G.jam.mon; }, tick(e, dt) { if (!G.jam) return; G.jam.mon.t += dt; jamTick(dt, () => { G.ev = null; }, m => breach(m)); } },
  };
  const startEvent = k => { G.ev = { type: k, t: 0 }; events[k].start(G.ev); };

  // ---- input ----
  Game.press = () => {
    if (!G || G.phase === 'end') return; if (G.quick) return G.quick.press(); const e = G.ev; if (G.jam) { G.jam.n += 1; A.thud(.5); G.press = 1; G.shake = Math.max(G.shake, .35); return; }
    if (e) { if (e.type === 'brake') events.brake.press(e); else if (e.type === 'hatch') e.hold = true; else if (e.type === 'phone') events.phone.press(e); else if (e.type === 'dark') { if (G.turn) Game.turn(); else A.buzz(); } return; }
    if (G.turn) { Game.turn(); return; } if (G.phase === 'open') closeDoors(); else if (G.phase === 'ride' || G.phase === 'opening') { G.press = 1; A.buzz(); }
  };
  Game.release = () => { if (G && G.ev) G.ev.hold = false; };
  Game.canTurn = () => G && !G.quick && !['breach', 'end', 'home', 'jam'].includes(G.phase) && !(G.ev && !['dark', 'phone'].includes(G.ev.type)) && !(stop().home && G.phase !== 'ride');
  Game.turn = () => { if (!G || !Game.canTurn()) return; G.turn ^= 1; G.ins = null; A.step(.18, G.turn ? .4 : -.4); if (G.turn) G.lookT = 0; };
  Game.inspect = p => { if (!G || !G.turn || (G.ev && G.ev.type !== 'dark') || !p || p.leaving || p.walk || p.front) return; G.ins = { p, t: 0, k: 0 }; A.click(); if (!p.d.dog) A.voice(p.d.h < 1.3 ? 2.1 : p.d.fem ? 1.6 : .95, 5, .05); UI().card(p); };
  // a number key turns you round and looks at that passenger in one go
  Game.lookAt = n => { if (!G) return false; if (G.quick) return G.quick.num(n); const p = G.aboard.find(q => q.no === n && !q.leaving && !q.walk && !q.front); if (!p) { A.buzz(); return false; } if (!G.turn) Game.turn(); if (!G.turn) return false; Game.inspect(p); return !!G.ins; };
  Game.uninspect = () => { if (G) G.ins = null; };
  // throw somebody out. Between floors they go and stand at the doors and the lift hurries to the next stop
  // whoever is thrown out gets off at an empty landing of their own, so nobody who is waiting loses their place
  const drop = on => { const s = stop(); if (on && !s.drop) { G.plan.splice(G.idx, 0, { type: 'empty', drop: true, theme: G.r.pick(G.mode.themes.filter(t => t !== 'flood')), seed: G.r.int(1, 9999), note: null, floor: Math.max(2, (G.from || s.floor + 2) - 1), event: null, fired: 1 }); } else if (!on && s.drop && !G.aboard.some(q => q.marked)) G.plan.splice(G.idx, 1); else return; if (!G.depart) { const n = stop(); W.setCorridor(n.theme, n.seed, n.note); } };
  Game.kick = Game.mark = p => {
    if (!G || !p || p.leaving || ['breach', 'end', 'closing', 'jam', 'home'].includes(G.phase)) return; if (p.vip) { say(`Not ${p.name}. Get them to floor 1.`, 'sys', 2.5); G.ins = null; return; } A.click(); G.ins = null; const side = p.x >= 0 ? 1 : -1;
    if (stop().home) { p.marked = !p.marked; say(p.marked ? `Number ${p.no} stays in the lift at the bottom.` : `Number ${p.no} gets off with the rest.`, 'sys', 3); return; }
    if (p.marked) { p.marked = p.front = false; p.walk = [[side * 1.1, 1.3], [side * 1.15, 2.3], SL[p.slot].slice()]; say(`Number ${p.no} goes back to their place.`, 'sys', 2.5); if (G.phase === 'ride') drop(false); return; }
    p.marked = true; if (G.phase === 'open') { beginLeave(p); G.turn = 0; return; }
    const n = G.aboard.filter(q => q.front).length; if (G.phase === 'ride') drop(true); p.front = true; p.walk = [[side * 1.15, 2.3], [side * 1.1, 1.3], [[-.45, .45, 0][n % 3], .62 + (n > 2 ? .3 : 0)]]; A.thud(.6); say(`Number ${p.no} gets off at the next stop.`, 'sys', 3); setTimeoutG(.45, () => { if (G.phase === 'ride' && !G.over) { G.turn = 0; G.ins = null; } });
  };
  Game.pick = (x, y) => { if (!G || !G.turn || G.yaw < .85) return null; let best = null, bd = 1e9; for (const p of G.aboard) { const h = (p.d.h || 1.7), a = CAP.R.project([p.x, h * .55, p.z]), b = CAP.R.project([p.x, h, p.z]); if (!a || !b) continue; const hh = Math.max(20, Math.abs(a[1] - b[1])) * 1.25; if (Math.abs(x - a[0]) < Math.max(24, hh * .42) && Math.abs(y - a[1]) < hh * 1.15 && a[2] < bd) { bd = a[2]; best = p; } } return best; };
  const beginLeave = p => { p.leaving = true; p.falseGo = 0; const side = p.x >= 0 ? 1 : -1; p.walk = p.front ? [[0, -.5], [side * .5, -3.2]] : [[side * 1.15, 2.3], [side * 1.1, 1.3], [side * .3, .1], [0, -.5], [side * .5, -3.2]]; p.front = false; if (G.ins && G.ins.p === p) G.ins = null; if (!p.mimic) UI().bubble(p, G.r.pick(['Please. Not here.', 'You are making a mistake.', 'I am not one of them.', 'Look at me. Look at me!']), 3); else UI().bubble(p, G.r.pick(['As you like.', 'You will want me later.', '...']), 3); };

  // ---- help ----
  // the next stop, told straight
  Game.ahead = () => { const nx = stop().drop ? G.plan[G.idx + 1] : stop(), k = nx.type; if (nx.home) return 'The next stop is the last one.'; if (k === 'empty') return 'Nobody is waiting at the next one.'; if (['human', 'late'].includes(k)) return 'The next one is a person. Wait for them.'; if (k === 'group') return 'Two people are waiting. Hold the doors for both.'; if (k === 'mimic' || k === 'double') return lodger() ? 'The next one is a person. Wait for them.' : 'The next one looks human. It is not.'; if (['chase', 'crawler', 'tall', 'portrait', 'waver'].includes(k)) return 'A person is coming, and something is behind them.'; return k === 'turner' ? 'The next one will stop and ask. Do not let it in.' : k === 'false' ? 'The next floor is not floor 1, whatever it says.' : 'Nobody on the next floor is human. Shut the doors early.'; };
  // each hint on the same fake says more than the last: which test, then two suspects, then the answer
  Game.hint = () => {
    if (G && G.quick) return G.quick.hint(); if (!G || ['breach', 'end', 'home'].includes(G.phase) || G.jam) return; const lg = lodger(), known = lg && !lg.marked && (G.stopsDone > lg.since), use = t => { G.hints--; A.chime(); say(t, 'perk', 6); };
    if (G.hints <= 0) { A.buzz(); say('No hints left tonight.', 'sys', 2.5); return; }
    if (known) { if (G.clue.id !== lg.id) G.clue = { id: lg.id, n: 0 }; const n = G.clue.n++; if (n === 0) return use(lg.stow ? 'One passenger never boarded. ' + CAP.CLUES[Object.keys(lg.tells)[0]].hint : CAP.CLUES[Object.keys(lg.tells)[0]].hint); const o = humans().filter(p => !p.vip && !p.clear); if (n === 1 && o.length) { const q = lg.twin ? G.aboard.find(p => p.id === lg.twin) || G.r.pick(o) : G.r.pick(o), two = [lg.no, q.no].sort((a, b) => a - b); return use(`It is number ${two[0]} or number ${two[1]}.`); } return use(`Number ${lg.no} is the fake. Throw them out.`); }
    const m = danger(); if (m && G.phase !== 'ride') return use(door(m)); if (G.phase === 'ride') return use(Game.ahead()); if (G.vis.some(v => v.type === 'human' && !v.status)) return use('That is a person. Let them walk in.'); return use('Nobody else is coming. Shut the doors.');
  };
  const danger = () => G.vis.filter(v => v.type === 'mon' && !v.leaving && (!v.hidden || ['caller', 'drowned'].includes(v.kind))).sort((a, b) => b.z - a.z)[0];
  const waiting = () => G.vis.find(v => v.type === 'human' && !v.status) || G.aboard.find(p => p.walk && !p.leaving && !p.marked && p.z < .8);
  const door = m => { if (m.revealing !== undefined) return 'That was the fake. Shut the doors.'; if (m.kind === 'waver' && m.wave > .45) return 'Its hand is up. Wait.'; if (waiting()) return 'Somebody is being followed. Let them in, then shut the doors.'; return CAP.DOOR[m.turner ? 'turner' : m.kind] || 'Not a person. Shut the doors.'; };
  // the one thing worth doing right now, or null. a: the control that does it
  Game.coach = () => {
    if (!G || G.paused || ['breach', 'end', 'home', 'closing'].includes(G.phase)) return null; const e = G.ev, m = G.mode, lg = lodger(), lamp = Game.lamp(), C = (t, a = '', k = '') => ({ t, a, k });
    if (G.jam) return C('Something is in the doors. Press fast.', 'main', 'bad'); if (e) { if (e.type === 'brake') return C('Press when the marker is in the green.', 'main', 'bad'); if (e.type === 'hatch') return e.pull ? C('It is pulling. Hold.', 'main', 'bad') : C('Let go and rest your grip.', '', 'bad'); if (e.type === 'phone') return C('Answer it for a free hint.', 'main'); if (e.type === 'dark') return G.turn ? C(lg ? 'A fake\u2019s eyes shine in the dark.' : 'No eyes are shining. Everyone here is a person.', '') : C('Turn round. A fake\u2019s eyes shine in the dark.', 'turn'); }
    if (G.over && G.phase === 'open') return G.turn ? C('Choose somebody to put off.', G.ins ? 'out' : 'num', 'bad') : C(`${HEAVY}. Turn round and choose somebody to put off.`, 'turn', 'bad');
    if (G.turn) { if (!m.fakes && !lg) return m.aid > 1 ? C('No fakes on this shift. Watch the doors.', 'main') : null; if (lamp === 'clear') return m.aid > 1 ? C('The lamp is green. Everyone here is a person.', 'main') : null; if (lamp !== 'fake' || lg.marked) return null; if (!G.ins) return m.aid > 1 ? C('One of them is a fake. Look at each one.', 'num') : null; if (m.aid < 3 || G.ins.t < .9) return null; const f = Game.fails(G.ins.p); return f.length ? C(`${f[0] === 'norecord' ? 'They never boarded.' : CAP.CLUES[f[0]].bad} This is the fake.`, 'out', 'bad') : C('This one passes every test. Try the next.', 'right'); }
    if (G.phase === 'open') { if (G.falseT != null) return m.aid > 1 || G.fresh.has('false') ? C(CAP.DOOR.false, 'main', 'bad') : null; const v = danger(), w = waiting(); if (v) { const k = v.turner ? 'turner' : v.kind, seen = v.revealing !== undefined || (v.turner ? v.asked || (m.aid > 2 && v.z > -4) : v.z > -9 || w); if (!seen || !(m.aid > 2 || v.revealing !== undefined || G.fresh.has(k) || (m.aid > 1 && m.level < 3))) return null; const t = door(v); return C(t, /Wait|followed/.test(t) ? '' : 'main', 'bad'); } if (w) return m.aid > 2 && G.stopsDone < 3 ? C('Footsteps, and walking straight in. That is a person.', '') : null; if (G.voiceT != null) return null; if (G.pt > (m.aid > 2 ? .8 : 4)) return C('Nobody else is coming. Shut the doors.', 'main'); return null; }
    if (lamp === 'fake' && !lg.marked && (m.aid > 2 || G.stopsDone <= lg.since + 1 || G.feedT > m.feed * .55)) return C(G.feedT > m.feed * .55 ? 'It is getting ready to strike. Turn round.' : 'Red lamp. Turn round and find the fake.', 'turn', 'bad');
    if (lamp === 'broken' && G.witness && (G.turn || Game.canTurn())) return C('The count dropped. A fake is aboard. Turn round.', 'turn', 'bad'); return null;
  };
  const feedOn = (lg, hs) => { G.feedT = 0; const v = victims(1, hs)[0]; take(v, 'eaten'); G.dip = 1.1; A.power(false); A.crunch(); setTimeoutG(.8, () => { A.count(false); }); G.witness = 1; say(`Number ${v.no}, ${v.name}, is gone. It struck behind your back.`, 'alarm', 4.5); };

  // ---- main tick ----
  Game.update = dt => {
    Game.time += dt; if (!G) { A.update(dt, { moving: false, tension: 0, music: 1, sour: 0 }); return; } if (G.paused) return; if (G.quick) return G.quick.tick(dt);
    const e = G.ev, st = stop(); G.pt = (G.pt || 0) + dt; G.press = Math.max(0, G.press - dt * 5); G.shake = Math.max(0, G.shake - dt * 1.5); G.dip = Math.max(0, G.dip - dt); if (G.hands && (G.hands.t -= dt) < 0) G.hands = null; if (G.faceWall) G.faceWall = Math.max(0, G.faceWall - dt);
    G.yaw = damp(G.yaw, G.turn, 8, dt); G.pitch = damp(G.pitch, e && e.type === 'hatch' ? 1 : 0, 6, dt); if (Math.abs(G.yaw - G.turn) < .002) G.yaw = G.turn; const watching = G.yaw > .5;
    if (G.ins) { G.ins.t += dt; G.ins.k = Math.min(1, G.ins.k + dt * 2.2); }
    if (G.redOut) { G.redOut = Math.max(0, G.redOut - dt); G.red = G.redOut; }

    if (G.vipLost && !['breach', 'end'].includes(G.phase)) { const p = G.vipLost; G.vipLost = null; return finish(false, `${p.name} is gone. There was only one person you had to save.`); }
    // passengers
    for (const p of G.aboard.slice()) {
      p.t = (p.t || 0) + dt; p.inT = (p.inT || 0) + dt; if (!p.no) p.no = nextNo(); if (p.marked && !p.leaving && !st.home && G.phase === 'open') beginLeave(p);
      if (p.walk) { const [tx, tz] = p.walk[0]; if (walkTo(p, tx, tz, p.leaving ? 2.1 : p.run && p.inT < 1 ? 2.6 : 1.6, dt)) { p.walk.shift(); if (!p.walk.length) p.walk = null; }
        if (p.leaving && p.z < -.35) { G.aboard.splice(G.aboard.indexOf(p), 1); G.vis.push(p); G.lastGood = G.pt; if (st.home) { flag(p, p.mimic ? 'escaped' : 'saved'); if (!p.mimic) A.count(true); G.bank += p.mimic ? 0 : 1; p.type = 'gone'; } else if (G.falseT != null && p.falseGo) { flag(p, 'false'); p.type = 'gone'; A.count(false); } else { G.countFlash = -1; A.count(false); if (p.mimic) { flag(p, 'purged'); G.purged++; A.chime(); say(`Number ${p.no} was the fake. Now shut the doors.`, 'perk', 4.5); p.type = 'mon'; p.revealing = 0; p.speed = 3.1 * G.mode.speed; note(p.stow ? 'stow' : p.double ? 'double' : 'mimic'); } else { flag(p, 'out'); p.type = 'left'; say(`Number ${p.no} was a real person.`, 'alarm', 4.5); } } } continue; }
      idle(p, dt); p.rot += wrap((G.faceWall ? 0 : PI) - p.rot) * Math.min(1, dt * 5); const lg = lodger();
      if (p.d.dog) { p.growl = !!lg; const tgt = lg ? clamp(wrap(Math.atan2(lg.x - p.x, lg.z - p.z) - p.rot), -1.5, 1.5) : Math.sin(p.t * .7) * .5; p.hy = damp(p.hy || 0, tgt, 4, dt); }
      else if (p.role === 'child' && lg && G.stopsDone > lg.since) { p.hy = damp(p.hy || 0, clamp(wrap(Math.atan2(lg.x - p.x, lg.z - p.z) - p.rot), -1.5, 1.5), 5, dt); }
      else { p.stareLock = G.ins && G.ins.p === p ? 1 : 0; if (p.shine > .1) p.stareLock = 1; p.hy = damp(p.hy || 0, p.stareLock ? wrap(Math.atan2(-.1 - p.x, 1.25 - p.z) - p.rot) : Math.sin(p.t * .43 + p.id * 2) * .42 + (Math.sin(p.t * .19 + p.id) > .4 ? .5 : 0), p.stareLock ? 8 : 3, dt); }
      if (G.ins && G.ins.p === p && G.ins.t > 1) p.checked = true; p.blackEyes = !!(p.mimic && p.tells.eyes && G.ins && G.ins.p === p && G.ins.t > .7 && (G.ins.t - .7) % 2 < 1.35);
    }
    // corridor
    for (const v of G.vis.slice()) { v.t = (v.t || 0) + dt; if (v.leaving && v.walk) { if (walkTo(v, ...v.walk[0], v.type === 'gone' ? 2 : 1.7, dt)) { v.walk.shift(); if (!v.walk.length) { v.walk = null; if (v.type === 'mon') v.leaving = false; if (v.type === 'gone' && v.z < -6) v.hidden = true; } } } else if (v.type === 'left') { idle(v, dt); v.rot += wrap(-v.rot) * Math.min(1, dt * 3); if (!v.said && v.t) { v.said = 1; } } }
    const live = ['opening', 'open', 'closing'].includes(G.phase);
    if (live && !G.turn) tickVisitors(dt, watching); // the hall holds still while your back is to it

    switch (G.phase) {
      case 'ride': {
        const go = !(e && ['brake', 'hatch', 'dark', 'pry', 'phone'].includes(e.type)); if (go) { const lg = lodger(), front = G.aboard.some(p => p.front || (st.home && p.marked)), left = G.rd - G.rt; if (!G.depart && left < 1.4 && !front && ((G.turn && G.hold < G.mode.wait) || (G.mode.lesson && lg && !lg.marked && G.stopsDone > lg.since && G.hold < 60))) G.hold += dt; else { if (G.turn && left < 1.4) { G.turn = 0; G.ins = null; say('The doors are opening.', 'sys', 2); } G.rt += dt * (front && !st.home && !G.depart ? 2.4 : 1); } } const rem = G.rd - G.rt; G.speed = e && e.type === 'brake' ? 5 : e ? .15 : 1; G.scroll += dt * (e && e.type === 'brake' ? 15 : e ? .5 : 3.4);
        if (G.depart) { const k = G.rt / .95; G.cy = 7 * k * k; if (k >= .97) { G.depart = false; G.cy = -7; G.vis = []; W.setCorridor(st.theme, st.seed, st.note); G.dawn = st.home ? 1 : 0; } } else if (rem < 1.25) { G.cy = -7 * (1 - Math.sin(clamp(1 - rem / 1.25) * PI / 2)); if (!G.dinged) { G.dinged = 1; st.type === 'false' ? A.sourDing() : A.ding(); } } else G.cy = -7;
        const f = lerp(G.from, st.floor, clamp(G.rt / (G.rd - .8))); G.floor = e && e.type === 'brake' ? Math.floor(Math.random() * 90 + 9) : st.type === 'false' && rem < 1.6 ? 1 : Math.round(f);
        if (st.event && !st.fired && G.rt > (st.home ? 1.6 : G.rd * .36) && !G.depart) { st.fired = 1; startEvent(st.event); } if (G.ev && events[G.ev.type].tick) events[G.ev.type].tick(G.ev, dt);
        if (rem <= 0 && G.phase === 'ride') { G.cy = 0; G.dinged = 0; G.floor = st.type === 'false' ? 1 : st.floor; G.phase = 'opening'; G.pt = 0; G.queued = false; G.ins = null; A.door(); if (st.home) { G.turn = 0; G.dawn = 1; } G.lastGood = 0; G.vis = []; arrive[st.type](); if (st.home) G.homeT = 1.5; }
        break;
      }
      case 'opening': G.doors = smooth(G.pt / .85); if (G.pt > .85) { G.doors = 1; G.phase = st.home ? 'home' : 'open'; G.pt = 0; } break;
      case 'open': {
        if (G.voiceT != null && (G.voiceT -= dt) < 0) { G.voiceT = null; UI().ahead('"Hold the door! Please!"'); A.voice(1.3, 6, .06); if (st.type === 'late') setTimeoutG(.7, () => say('(running footsteps)', 'fx', 3)); else if (perk('blind')) setTimeoutG(.9, () => bubbleFrom('blind', 'Nobody is running. Close it.'));  }
        if (G.falseT != null) { if ((G.falseT -= dt) < 0) { const p = G.aboard.find(q => !q.mimic && !q.leaving && !q.vip); G.falseT = 1.25; if (p) { p.falseGo = 1; p.leaving = true; const s = p.x >= 0 ? 1 : -1; p.walk = [[s * 1.15, 2.3], [s * 1.1, 1.3], [s * .3, .1], [0, -.5], [s * .4, -8]]; if (!G.falseN++) { UI().bubble(p, 'We made it. This is the lobby!', 3); } } } G.lamp = clamp(1 - G.falseN * .12, .4, 1); }
        if (G.queued && !G.aboard.some(p => p.leaving) && !G.vis.some(p => p.leaving && p.z > -.7)) closeDoors();
        if (G.over) { G.over -= dt; if (Game.load() <= G.mode.limit && Game.count() <= 12) { G.over = 0; say(CAP.CLUES.weight ? 'Light enough. Close the doors.' : 'That is better. Close the doors.', 'sys', 2); } else if (G.over <= 0) { if (G.mode.out) { G.over = 99; monster('runner', -17, 3.6); say('(something is running)', 'fx', 3); } else G.over = 7; } }
        const quiet = !G.vis.some(v => (v.type === 'mon') || (v.type === 'human' && !v.status)); if (quiet && !G.over && G.pt - Math.max(0, G.lastGood || 0) > (G.mode.aid > 2 ? 14 : 10) && !G.loiter && !G.turn) { if (G.mode.out && G.mode.level > 1) { G.loiter = 1; monster('runner', -21, 4); A.growl(.2); } else closeDoors(); }
        break;
      }
      case 'closing': { const hold = G.vis.some(p => p.dash && p.z < .3); if (!(hold && G.doors < .55)) G.doors = Math.max(0, G.doors - dt / (G.mode.closeT || .72)); if (G.doors <= 0) { G.loiter = 0; closed(); } break; }
      case 'jam': G.vis.forEach(v => { if (v !== G.jam.mon && v.type === 'human') v.shutAt = 1; }); jamTick(dt, depart, breach); break;
      case 'home': {
        G.homeT -= dt; const p = G.aboard.find(q => !q.leaving && !q.marked && !q.walk); if (p && G.homeT < 0) { G.homeT = .62; p.leaving = true; const s = p.x >= 0 ? 1 : -1; p.walk = [[s * 1.15, 2.3], [s * 1.1, 1.3], [s * .3, .1], [0, -.5], [s * G.r.range(.1, .9), -9.6]]; }
        if (!p && !G.aboard.some(q => q.leaving) && G.homeT < -1.6) { if (G.mode.endless) { for (const q of G.aboard) q.marked = false; A.door(); G.phase = 'closing'; G.pt = 0; G.dawnOut = 1; const esc = G.vis.filter(v => v.status === 'escaped').length; say(esc ? `${esc === 1 ? 'One' : esc} of them was not a person.` : 'Safe. The lift goes on down.', esc ? 'alarm' : 'sys', 3.5); } else finish(true); }
        break;
      }
      case 'breach': {
        const b = G.br, o = b.t; b.t += dt; G.doors = damp(G.doors, 0, 9, dt); const D = 1.05; if (o < D && b.t >= D) { if (b.dead) { A.crunch(); setTimeoutG(.9, () => finish(false, b.why || (b.mon.kind === 'person' ? 'The lodger got hungry.' : `${CAP.NOTES[b.mon.kind] ? CAP.NOTES[b.mon.kind][0] : 'It'} got in, and nobody was left to stand between you.`))); b.t = D; b.held = 1; } else { A.crunch(); A.scream(.5); b.v.forEach(p => take(p, b.guard ? 'guard' : 'taken')); G.vis = G.vis.filter(v => v !== b.mon); } }
        if (b.held) { b.t = D + .01; } if (!b.dead && o < 2 && b.t >= 2) { A.count(false); G.red = 1; G.redOut = 1.6; A.power(true); say((b.guard ? `The guard stopped it. ${b.v[0].name} is gone.` : b.v.length ? `${MN(b.mon)} got in and took ${b.v.map(p => p.name).join(b.v.length > 2 ? ', ' : ' and ')}.` : `${MN(b.mon)} got in. It let you go, once.`) + (G.mode.aid > 1 ? ' Shut the doors sooner.' : ''), 'alarm', 4); G.witness = 0; }
        if (!b.dead && b.t > 3.1) { G.br = null; G.ev = null; if (b.mid || G.wasRide) { G.phase = 'ride'; } else { for (const v of G.vis) if (v.type === 'human') v.shutAt = 1; depart(); } }
        break;
      }
    }
    if (G.phase !== 'breach') G.wasRide = G.phase === 'ride'; for (const q of (G.timers || []).slice()) if ((q[0] -= dt) < 0) { G.timers.splice(G.timers.indexOf(q), 1); q[1](); }

    // the fake strikes only when your back has been turned for long enough
    const lg = lodger(); if (lg && !lg.walk && !lg.marked && !lg.leaving && ['ride', 'open', 'opening'].includes(G.phase) && !G.ev && !st.home && G.stopsDone > lg.since) {
      const hs = humans().filter(p => !p.walk && !p.marked), hot = G.feedT / G.mode.feed; if (!watching && !G.turn && !(G.mode.lesson && G.hold > 0)) G.feedT += dt; if (hot > .6 && !watching) { G.beat = (G.beat || 0) - dt; if (G.beat < 0) { G.beat = 1.15 - hot * .6; A.heart(.5 + hot * .5); } }
      if (!hs.length && !G.vis.some(v => v.type === 'human') && !watching) { G.hunger = (G.hunger || 0) + dt; if (G.hunger > 3 && !G.told.hunger) { G.told.hunger = 1; say('You are alone with it. Turn round and throw it out.', 'alarm', 5); A.whisper(6); } if (G.hunger > 20) { G.hunger = 0; die({ ...lg, reveal: 1, type: 'mon' }, `${lg.name} was never ${lg.label}. You were alone with it for too long.`); } } else if (hs.length) G.hunger = 0;
      if (hs.length && !watching && !G.turn && G.feedT > G.mode.feed) feedOn(lg, hs);
    }
    // passengers speak up. Real people tell the truth; a fake blames somebody else
    if (watching && G.turn && !G.ev && !G.ins) { G.lookT = (G.lookT || 0) + dt; if (G.lookT > .7 && !G.spoke) { G.spoke = 1; const hs = humans().filter(p => !p.walk && !p.d.dog), kid = hs.find(p => p.role === 'child'), dog = humans().find(p => p.d.dog && !p.walk), on = lg && !lg.marked && G.stopsDone > lg.since; if (on && kid) UI().bubble(kid, `Bear says number ${lg.no}.`, 4); else if (on && dog) { A.dog(); UI().bubble(dog, `(growls at number ${lg.no})`, 4); } else if (on && G.witness && hs.length) { G.witness = 0; UI().bubble(G.r.pick(hs), `It was number ${lg.no}. I saw it.`, 5); const o = hs.filter(p => p !== lg); if (o.length) setTimeoutG(1.2, () => { if (G.turn && !lg.leaving) UI().bubble(lg, `No. It was number ${G.r.pick(o).no}.`, 4.5); }); } else if (hs.length && G.r.chance(.4)) { const w = G.r.pick(hs); UI().bubble(w, G.r.pick(w.say), 3.6); } } } else if (!G.turn) { G.spoke = 0; G.lookT = 0; }

    const near = G.vis.filter(v => v.type === 'mon' && !v.hidden).reduce((m, v) => Math.max(m, clamp(1 + v.z / 12)), 0); G.tension = damp(G.tension || 0, G.jam ? 1 : G.phase === 'breach' ? 1 : G.ev ? .85 : Math.max(near * .95, G.over ? .6 : 0, lg && !humans().length ? .8 : 0), 3, dt);
    A.update(dt, { moving: G.phase === 'ride', speed: G.speed || 0, tension: G.tension, music: G.ev || G.phase === 'breach' || G.jam ? 0 : G.phase === 'ride' ? 1 : .45, sour: lg && G.stopsDone > lg.since ? .9 : 0, water: W.cor && W.cor.th.water });
  };
  const setTimeoutG = (t, f) => { (G.timers = G.timers || []).push([t, f]); };

  const tickVisitors = (dt, watching) => {
    const open = G.phase !== 'closing' || G.doors > .34;
    for (const v of G.vis.slice()) {
      if (v.leaving || v.type === 'left' || v.type === 'gone') { continue; }
      if (v.type === 'human') {
        if (v.status) continue; const shut = G.phase === 'closing' && !v.dash; if (shut) { v.shutAt = 1; if (v.z > -4) { v.speed = 2.6; } if (v.z < -.75) { v.z += v.speed * dt; stride(v, v.speed, dt); } else { idle(v, dt); v.up = damp(v.up || 0, .8, 8, dt); if (!v.bang) { v.bang = 1; A.bang(.5); UI().ahead(G.r.pick(['"No, wait!"', '"Open it! Open it!"', '"Please!"'])); } } continue; }
        const sp = v.dash ? 3.6 : v.speed; v.z += sp * dt; v.x += (-v.x) * Math.min(1, dt * (v.z > -2 ? 2 : .2)); stride(v, sp, dt); if (v.z > .3) { v.dash = false; board(v); } continue;
      }
      // monsters
      if (v.revealing !== undefined) { v.kind = 'person'; if (v.revealing < 1.5) { v.revealing += dt; idle(v, dt); v.rot += wrap(-v.rot) * Math.min(1, dt * 4); v.reveal = clamp((v.revealing - .7) / .7); if (v.revealing > .75 && !v.roar) { v.roar = 1; A.scream(.55); G.flick = .5; } continue; } }
      if (v.turner) { // everything about it is right until the doors move
        if (G.phase === 'closing' || v.turning !== undefined) { const o = v.turning || 0; v.turning = o + dt; v.speed = 0; v.reveal = clamp((v.turning - .1) / .55); if (!v.roar) { v.roar = 1; A.turn(); G.flick = .35; note('turner'); } if (v.z < -.45) { v.z = Math.min(v.far ? -1.4 : -.45, v.z + (v.far ? 9 : 4.5) * dt); stride(v, 3, dt, true); } if (G.phase === 'open' && v.turning > .8) return breach(v); continue; }
        if (v.z < -.72 || v.enter) { v.z += v.speed * dt * (v.enter ? .8 : 1); if (v.enter) v.x *= 1 - dt * 2; stride(v, v.speed, dt, true); if (v.z > -4.3 && !v.slip) { v.slip = G.mode.aid > 2 ? .4 : .2; G.flick = .2; if (perk('dog')) A.dog(); if (perk('blind')) bubbleFrom('blind', 'That one has no footsteps.'); else if (perk('child') && G.r.chance(.6)) bubbleFrom('child', 'Bear does not like that one.'); } if (v.z > .45) { v.z = .45; v.enter = 2; } }
        else idle(v, dt); if (v.slip > 0) { v.slip -= dt; v.blackEyes = v.slip > 0; if (v.slip <= 0) v.slip = -1; }
        if (v.z >= -.72) { if (!v.asked) { v.asked = 1; v.talk = 1; UI().ahead(G.r.pick(['"Is there room?"', '"Room for one more?"', '"May I come in?"', '"You are holding it for me?"'])); A.voice(v.d.fem ? 1.5 : .9, 5, .06); } v.wait = (v.wait || 0) + dt; if (v.wait > .9) v.talk = 0; if (v.wait > 2.5 / G.mode.speed && !v.enter) v.enter = 1; if (v.wait > 6.5) v.turning = 0; } continue;
      }
      if (v.kind === 'waver') { v.wt += dt * G.mode.speed; if (v.rush) { v.wave = damp(v.wave, 0, 10, dt); v.near = damp(v.near || 0, 1, 9, dt); v.z = Math.min(-.45, v.z + 14 * dt); v.x = damp(v.x, 0, 6, dt); stride(v, 6, dt); continue; } const c = v.wt % 2.75, up = c < 1.55; v.wave = damp(v.wave, up ? 1 : 0, 9, dt); if (up && !v.was && v.wt > 1) { v.step = 1.25; A.creak(); } v.was = up; if (v.step > 0) { const d = Math.min(v.step, 3.2 * dt); v.step -= d; v.z += d; stride(v, 2, dt); } else idle(v, dt); v.near = clamp(1 + v.z / 4); if (v.z > -.8) { if (open && G.phase === 'open') return breach(v); v.z = -.8; } continue; }
      if (v.kind === 'portrait') { v.z += v.speed * dt; v.near = clamp(1 + v.z / 5); v.x = lerp(v.side * .7, 0, smooth(1 + v.z / 1.6)); idle(v, dt); if (!v.roar && v.z > -4) { v.roar = 1; A.whisper(5); } if (v.z > -.25) { if (open) return breach(v); v.z = -.4; } continue; }
      if (v.kind === 'tall') G.lampOut = v.z + 1.4;
      if (v.kind === 'still' || v.kind === 'porter') {
        v.flickT -= dt; if (v.flickT < .16 && !v.jump) { v.jump = 1; G.flick = .3; G.black = .2; A.buzz(); v.z += v.kind === 'still' ? 1.9 * G.mode.speed : Math.max(2.4, -v.z * .5); v.pose = (v.pose || 0) + 1.7; A.step(.3, 0, 2); if (v.kind === 'porter') A.voice(.5, 3, .05); } if (v.flickT <= 0) { v.jump = 0; v.flickT = v.kind === 'still' ? G.r.range(.9, 1.5) : 1.7 / G.mode.speed; } v.near = smooth(1 + v.z / 4); if (v.z > -.7 && open) return breach(v); if (v.z > -1) v.z = Math.min(v.z, -.6); continue;
      }
      if (v.kind === 'caller') { v.timer -= dt; if (v.timer < .75) { v.hidden = false; v.near = 1; } if (v.timer < 0 && open) return breach(v); continue; }
      if (v.kind === 'drowned') { G.rip = (G.rip || 0) - dt; if (v.hidden && G.rip < 0) { G.rip = .34; (G.ripples = G.ripples || []).push({ x: v.x + G.r.range(-.15, .15), z: v.z, r: .3, a: .55 }); A.step(.12, 0, 1); } if (v.z < -2.3) { v.z += v.speed * dt; v.x = Math.sin(v.t * 1.4) * .5; if (v.z >= -2.6 && v.hidden) { v.hidden = false; A.step(.7, 0, 1); A.growl(.2); } } else { v.hidden = false; v.y = Math.min(0, v.y + dt * 1.5); v.near = clamp(1 + v.y); if (v.y > -.25) { v.z += 1.5 * G.mode.speed * dt; stride(v, 1.4, dt); } } if (v.z > -.35) { if (open) return breach(v); v.z = -.35; } continue; }
      const sp = v.speed * (v.kind === 'smiler' && v.z > -4 ? 1.35 : v.kind === 'backward' && v.z > -3 ? 1.5 : 1); v.z += sp * dt; stride(v, sp, dt, v.kind === 'smiler' && v.z < -4 ? false : false); v.near = clamp(1 + v.z / (v.kind === 'smiler' ? 7 : 3.2)); if (v.kind === 'long' || v.kind === 'many' || v.kind === 'runner') { if (!v.roar && v.z > -9) { v.roar = 1; A.growl(.32); } } if (v.kind === 'smiler' && !v.roar && v.z > -4) { v.roar = 1; A.whisper(4); }
      if (v.z > -.25) { if (open) return breach(v); v.z = -.4; }
    }
  };

  // ---- view ----
  Game.view = () => {
    const tm = Game.time, C = W.CAM, o = Game.opts; if (!G) { const a = Game.attract, sw = Math.sin(tm * .3) * .03; W.setCorridor(a.theme, a.seed, a.note); const cor = a.kind ? (['mimic', 'stow', 'turner'].includes(a.kind) ? [{ kind: 'person', d: Game.demo().d, reveal: smooth(Math.sin(tm * .8) * 1.5), x: a.x || 0, z: -1.1, t: tm }] : a.kind === 'false' ? [] : [{ kind: a.kind === 'returned' || a.kind === 'double' ? (a.kind === 'double' ? 'person' : 'returned') : a.kind, d: a.kind === 'returned' || a.kind === 'double' ? Game.demo().d : undefined, x: a.x || 0, z: a.kind === 'crawler' ? -1.6 : a.kind === 'long' || a.kind === 'many' || a.kind === 'waver' ? -1.9 : a.kind === 'tall' ? -2.3 : -1.25, t: tm, ph: tm * 2.4, amt: a.kind === 'still' ? 0 : .35, wave: .5 + .5 * Math.sign(Math.sin(tm * 1.7)) * Math.min(1, Math.abs(Math.sin(tm * 1.7)) * 3), near: a.kind === 'long' ? .2 : .55 + .45 * Math.sin(tm * .7), pose: Math.floor(tm / 1.6) * 1.7, y: 0 }, ...(a.kind === 'double' ? [{ kind: 'person', d: Game.demo().d, x: (a.x || 0) - .75, z: -1.6, t: tm + 3 }] : [])]) : []; T.setLed(a.led || '13', false, .4); CAP.R.fx = { ab: .15, dark: a.dark || 0, grain: .05, glitch: 0, flash: [0, 0, 0, 0] }; return { time: tm, cam: { p: [C.x, C.y, C.z + .1], yaw: sw + Game.look[0] * .08, pitch: -.03 + Game.look[1] * .05, fov: 1.02 }, doors: 1, cy: 0, moving: false, scroll: 0, lampMul: 1, cabin: 1, red: 0, torch: 0, corridor: cor, riders: [], stains: [], close: 0 }; }
    const st = stop(), e = G.ev, y = G.yaw, br = G.br, sh = G.shake * (o.flash ? 1 : .35), mv = G.phase === 'ride' ? 1 : 0; let yaw = PI * smooth(y), pitch = 0, fov = 1.02, cx = C.x, cz = lerp(C.z, 1.2, smooth(y)); yaw += Game.look[0] * .13; pitch += Game.look[1] * .1; pitch += Math.sin(tm * 7) * .0025 * mv; pitch += G.pitch * .82; cz += G.pitch * .15;
    if (G.ins) { const p = G.ins.p, k = smooth(G.ins.k), hh = (p.d.h || 1.7) * (p.d.dog ? .75 : .9), dx = p.x - cx, dz = p.z - cz, ty = PI - Math.atan2(dx, dz), dist = Math.hypot(dx, dz); const port = CAP.R.asp < 1, aside = port && G.quick, off = aside ? .09 : port ? 0 : .03; yaw = lerp(yaw, ty + off * .62, k); pitch = lerp(pitch, Math.atan2(hh - C.y - (aside ? .05 : port ? .16 : .05), dist), k); fov = lerp(1.02, clamp(1.05 / dist, .42, .8), k); }
    const cam = { p: [cx + (Math.random() - .5) * .03 * sh, C.y + Math.sin(tm * 1.6) * .006 + (Math.random() - .5) * .05 * sh, cz], yaw, pitch: pitch + (Math.random() - .5) * .02 * sh, roll: (Math.random() - .5) * .02 * sh, fov };
    G.flick = Math.max(0, (G.flick || 0) - 1 / 60); G.black = Math.max(0, (G.black || 0) - 1 / 60); let cabin = 1, red = G.red || 0, lamp = G.mode.lamp * (G.lamp ?? 1); if (st.type !== 'false') G.lamp = 1; if (G.black > 0) lamp *= .06; if (G.dip > 0) cabin = G.dip > .25 ? .04 : .5; if (e && e.type === 'dark') cabin = e.t < .4 ? (o.flash && Math.random() < .5 ? .7 : .2) : .015; if (G.over) red = Math.max(red, .55 + .35 * Math.sin(tm * 6)); if (e && e.type === 'hatch') { cabin = .55; } if (st.home && G.dawn) lamp = 1; if (G.jam) red = Math.max(red, .5);
    const riders = G.aboard.map(p => p), corridor = G.vis.filter(v => v.z < -.1), inl = G.vis.filter(v => v.z >= -.1); const fx = CAP.R.fx = { ab: .06 + (G.tension || 0) * .28, dark: 0, grain: .024 + (G.tension || 0) * .02, glitch: 0, flash: [0, 0, 0, 0] };
    let extra = [], under = null; if (e && e.type === 'hatch' && e.open > .12) extra.push({ kind: 'rider', x: 0, z: .9, y: 3.32 - e.open * .55, t: tm }); if (br) { const D = 1.05, t = br.t; if (t < .2) { cabin = .02; lamp *= .1; red = 0; } else if (t < D) { const k = br.mon.kind, m = { ...br.mon, hidden: false, leaving: false, near: 1, amt: .2, t: tm, reveal: br.mon.reveal ?? (k === 'person' ? 1 : 0), x: cam.p[0], roll: 0 }; const u = clamp((t - .2) / (D - .2)), z = lerp(.95, .33, smooth(Math.min(1, u * 2.4))) - u * .05; m.grow = u; if (CAP.WARDROBE[k]) { m.as = k; m.kind = 'scare'; m.d = null; } if (k === 'person') m.reveal = 1; m.rot = br.turned ? PI : 0; const q = CAP.measureHead(m), dir = br.turned ? 1 : -1; m.x = cam.p[0] - q[0]; m.y = C.y - q[1] + Math.sin(t * 60) * .02 * sh; m.z = cam.p[2] + dir * z - q[2]; extra.push(m); under = { p: [cam.p[0] + .25, C.y - .42, cam.p[2] + dir * .18], c: [5.5, 3.9, 3].map(c => c * (o.flash ? (Math.sin(t * 47) > -.5 ? .85 : .2) : .6)) }; cabin = o.flash ? (Math.sin(t * 50) > -.3 ? .35 : .08) : .25; red = .3; fx.glitch = o.flash && (u < .12 || (u > .55 && u < .62)) ? .5 : 0; fx.ab = .55; fx.grain = .03; } else if (t < 2 || br.dead) { fx.dark = 1; } }
    if (G.phase === 'end') fx.dark = clamp(.45 + G.result.won * -.1); if (G.countFlash < 0 && o.flash) { fx.flash = [.5, .02, .02, .16 * -G.countFlash]; } G.countFlash = (G.countFlash || 0) * .93;
    for (const r of G.ripples || []) { r.r += .02; r.a *= .97; } G.ripples = (G.ripples || []).filter(r => r.a > .02);
    T.setLed(G.floor < 0 ? String(G.floor) : W.cor.key === 'wrong' && G.cy === 0 && Math.sin(tm * 3) > .6 ? '??' : String(G.floor ?? ''), red > .4 || G.floor === 1 && st.type === 'false' && Math.sin(tm * 9) > .9, Game.load() / G.mode.limit);
    const jm = G.jam; let jc = corridor; if (jm && e) jc = [...corridor, { ...jm.mon, near: 1, amt: .3 }];
    return { time: tm, cam, doors: G.doors, cy: jm && e ? -7 : G.cy, moving: G.phase === 'ride', scroll: G.scroll, lampMul: lamp, flick: G.flick > 0 && o.flash, cabin, red, torch: G.quick && e && e.type === 'dark' ? 0 : G.mode.torch, corridor: jc, riders: [...riders, ...inl, ...extra], stains: G.stains, hatch: e && e.type === 'hatch' ? e.open * .9 + (e.pull ? .06 : 0) : 0, hatchShake: e && e.pull ? Math.sin(tm * 50) * .02 : 0, close: G.phase === 'open' && !G.turn, press: G.press, jam: jm ? { force: jm.force, look: jm.look } : null, under, lampOut: G.lampOut, ripples: G.ripples, hand: G.hands, dawn: G.dawn && st.home && G.cy > -7 ? 1 : 0, fogMul: G.mode.fogMul || (G.mode.torch ? 1.25 : 1), mirror: G.ins && G.ins.k > .5 ? { d: G.ins.p.d, k: clamp((G.ins.k - .5) * 2), hide: G.ins.p.mimic && G.ins.p.tells.mirror && G.ins.p.mirrorHide, reveal: G.ins.p.mimic && G.ins.p.tells.mirror && !G.ins.p.mirrorHide } : null };
  };
  Game.stop = stop; let demo; Game.demo = () => demo || (demo = CAP.makePerson(CAP.rng(12), new Set(), 'clerk'));
  Game.events = events; Game.arrive = arrive; Game.kit = { walkTo, stride, idle, wrap }; return CAP.Game = Game;
};
