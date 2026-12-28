// Quick ride: the game with one button. Let people in, shut monsters out, fill the lift. Three hearts, and it only gets faster.
// It borrows the lift, the crowd and the monsters from the full game but keeps its own short set of rules here.
CAP.QUICK = {
  need: [3, 5, 6, 8, 9, 10, 11], hearts: 3, step: 5, most: 5, // people to fill the lift, hearts, right answers for each extra multiplier, highest multiplier
  gentle: [1.5, 1.25], // monsters take this much longer in the first lifts
  points: { person: 10, shut: 10, close: 25, eyes: 50, home: 5 },
  // what each lift adds to the ones before it
  kinds: [['long', 'runner', 'many'], ['tall'], ['bent', 'portrait'], ['backward', 'smiler']], grim: ['widow', 'priest', 'pianist', 'blind', 'guard'], // the plainest monsters first; people in black stay away until lift 4
  floors: [['hotel', 'ward'], ['service', 'office'], ['school', 'archive'], ['mall', 'hotel'], ['flood', 'ward'], ['wrong', 'service']],
  tips: { person: 'A person. Let them in.', mon: 'Not a person. {Tap} to shut the doors!', chase: 'Let them in, then shut the doors!', eyes: 'Black eyes. Not a person!', dark: 'Somebody extra got in. {Pick} the glowing eyes!' },
};
CAP.brag = r => `I scored ${r.score} in Capacity and got ${r.people} ${r.people === 1 ? 'person' : 'people'} out alive. Can you beat it?`;
CAP.quick = seed => {
  const Q = CAP.QUICK, W = CAP.World, A = CAP.A, Game = CAP.Game, UI = CAP.UI, { clamp, damp, smooth, lerp } = CAP.V, { walkTo, stride, idle, wrap } = Game.kit, PI = Math.PI, r = CAP.rng(seed ?? (Math.random() * 1e9) | 0), D = CAP.Save.data, save = D.quick = { best: 0, games: 0, people: 0, lift: 1, seen: {}, ...D.quick };
  const mode = { name: 'Quick ride', rule: 'Let people in. Shut monsters out.', lamp: 1, torch: 0, limit: 1e9, speed: 1, fogMul: .45 };
  const G = { key: 'quick', mode, r, aboard: [], vis: [], met: [], stains: [], timers: [], plan: [], idx: 0, phase: 'ride', rt: 0, cy: -7, doors: 0, turn: 0, yaw: 0, pitch: 0, scroll: 0, shake: 0, dip: 0, flick: 0, red: 0, press: 0, floor: 99, ev: null, br: null, ins: null,
    score: 0, hearts: Q.hearts, streak: 0, lift: 1, got: 0, need: Q.need[0], people: 0, out: 0, tip: '', cursor: -1, stops: 0 };
  const after = (t, f) => G.timers.push([t, f]), pace = () => Math.max(.5, 1 / (1 + .09 * (G.lift - 1) + .004 * G.stops)), easy = () => Q.gentle[G.lift - 1] || 1, times = () => Math.min(Q.most, 1 + Math.floor(G.streak / Q.step)), first = k => !save.seen[k], learn = k => { if (!save.seen[k]) { save.seen[k] = 1; CAP.Save.write(); } };
  let pops = 0; const pop = (text, kind = '') => UI.push('pop', { id: ++pops, text, kind }), gain = (n, text, kind) => { n *= times(); G.score += n; pop(`${text ? text + ' ' : ''}+${n}`, kind); };
  const right = () => { const was = times(); G.streak++; if (times() > was) { A.chime(); after(.35, () => pop(`${times()}× points`, 'up')); } };
  const lose = why => { G.streak = 0; G.hearts--; G.countFlash = -1; pop(why, 'bad'); A.count(false); N.rumble(1, .5); };

  // ---- who comes next ----
  const kinds = () => Q.kinds.slice(0, G.lift).flat(), floors = () => Q.floors[(G.lift - 1) % Q.floors.length]; let bag = [], last = '', floorNo = 0, darkAt = 0;
  const deal = () => { // a shuffled hand, so there is never a long run of the same thing
    if (!bag.length) { bag = ['person', 'person', 'person', 'mon', 'mon', 'mon']; if (G.lift > 1) bag.push('chase'); if (G.lift > 2) bag.push('eyes'); if (G.lift > 3) bag.push('group', 'eyes', 'chase'); r.shuffle(bag); if (G.stops < 2) bag = ['person', 'mon', 'person', 'mon', 'person', 'mon']; else for (const k of ['chase', 'eyes']) if (first(k) && bag.includes(k)) { bag.splice(bag.indexOf(k), 1); bag.unshift(k); break; } }
    return bag.shift();
  };
  const card = () => { if (G.got >= G.need) return { type: 'home', theme: 'lobby', seed: 5, note: null, home: true }; const type = deal(), F = floors(); return { type, theme: F[floorNo++ % F.length], seed: r.int(1, 9999), note: null }; };
  const kind = () => { const K = kinds().filter(k => k !== last); return last = r.pick(K); };
  const person = (z, t, o = {}) => { const used = new Set(['dog', ...(G.lift < 4 ? Q.grim : []), ...G.aboard.map(p => p.role)]), p = CAP.makePerson(r, used); Object.assign(p, { type: 'human', z, speed: -z / (t * pace()), x: r.range(-.2, .2), ph: 0 }, o); G.vis.push(p); return p; };
  const monster = (k, z, t, o = {}) => { const m = { type: 'mon', kind: k, z, speed: -z / (t * pace() * easy()), x: 0, rot: 0, ph: 0, t: r() * 9, ...o }; if (k === 'portrait') m.side = r.pick([-1, 1]); G.vis.push(m); return m; };
  const arrive = { // seconds are how long the walk to the doors takes
    person() { person(-7, 2.1); }, group() { person(-6, 2); person(-8.4, 2.8); }, mon() { const k = kind(); monster(k, k === 'runner' ? -11 : -8, k === 'runner' ? 1.9 : 2.5); },
    chase() { person(-6.5, 1.9); monster(G.lift > 2 && r.chance(.4) ? 'crawler' : 'runner', -11, 3.1); },
    eyes() { const p = person(-7, 2.2); Object.assign(p, { type: 'mon', kind: 'person', eyes: 1, blackEyes: true, stareLock: 1, mute: 1 }); }, home() { },
  };
  const slot = L => L.find(i => !G.aboard.some(p => p.slot === i)), side = p => p.x >= 0 ? 1 : -1;

  // ---- the ride ----
  const shown = () => { const s = G.plan[0]; W.setCorridor(s.theme, s.seed, s.note); G.dawn = s.home ? 1 : 0; };
  const go = () => { G.phase = 'ride'; G.rt = 0; G.swap = false; G.ev = null; G.br = null; G.tip = ''; G.stops++; G.from = G.floor; G.floor -= r.int(1, 3); if (G.floor < 1 && G.from >= 1) G.floor = 99; G.plan = [card()]; G.plan.push({ theme: floors()[floorNo % 2] }); G.lampOut = null; mode.fogMul = G.lift < 3 ? .45 : .7; };
  const shut = () => { if (G.phase === 'open') { G.phase = 'closing'; G.pt = 0; } };
  const board = p => { p.slot = slot(W.ORDER) ?? 0; p.walk = [[side(p) * .75, .7], [side(p) * 1.15, 1.7], [side(p) * 1.15, 2.4], W.SLOTS[p.slot].slice()]; G.vis.splice(G.vis.indexOf(p), 1); G.aboard.push(p); G.got++; G.people++; learn('person'); right(); gain(Q.points.person, '', 'ok'); A.count(true); G.tip = G.vis.length && first('chase') ? '{Tap} now!' : ''; if (!G.vis.length) shut(); };
  const caught = m => { G.phase = 'breach'; G.turnedAt = G.yaw > .5; G.turn = G.turnedAt ? 1 : 0; G.tip = ''; G.ev = null; G.br = { t: 0, mon: { ...m, reveal: 1 }, v: [], dead: false, turned: G.turnedAt }; A.hit(); after(.15, () => A.scream(1)); G.shake = 1; UI.clear(); };
  const press = () => {
    if (G.ev) { if (G.cursor >= 0) choose(line()[G.cursor]); return; } if (G.phase !== 'open') return; G.press = 1; A.click(); N.rumble(.4, .08);
    const P = G.vis.filter(v => v.type === 'human'), far = P.filter(v => v.z < -1.5), M = G.vis.filter(v => v.type === 'mon'); for (const p of P) if (!far.includes(p)) p.dash = true;
    if (far.length) { far.forEach(p => { p.shut = 1; }); G.wrong = 'That was a person'; } else if (M.length) { const m = M.sort((a, b) => b.z - a.z)[0]; G.held = m; learn(m.eyes ? 'eyes' : G.plan[0].type === 'chase' ? 'chase' : 'mon'); right(); m.z > -2.3 && !m.eyes ? gain(Q.points.close, 'Close!', 'hot') : gain(Q.points.shut, '', 'ok'); G.out++; if (m.eyes) A.turn(); }
    G.tip = ''; shut();
  };

  // ---- lights out: one passenger too many, and only their eyes show ----
  const line = () => G.aboard.filter(p => !p.walk).sort((a, b) => b.x - a.x);
  const dark = () => { const s = slot(r.shuffle([0, 1, 2, 3])); if (s == null) return false; const used = new Set(['dog', 'child', 'old', ...G.aboard.map(p => p.role)]), p = CAP.makePerson(r, used), q = W.SLOTS[s]; Object.assign(p, { slot: s, x: q[0], z: q[1], rot: PI, extra: 1, shine: 0 }); G.aboard.push(p); G.ev = { type: 'dark', t: 0, max: 4.6 * Math.max(.6, pace()), p }; G.turn = 1; G.cursor = -1; A.power(false); after(.5, () => A.whisper(4)); return true; };
  const choose = p => { const e = G.ev; if (!e || e.done || e.t < .5 || !p) return; const x = e.p; e.done = 1; G.tip = ''; if (p !== x) { lose('Wrong one'); G.aboard.splice(G.aboard.indexOf(x), 1); return caught({ ...x, type: 'mon', kind: 'person' }); } learn('dark'); right(); gain(Q.points.eyes, 'Got it!', 'hot'); G.out++; G.ev = null; x.shine = 0; x.reveal = 1; x.reach = 1; A.power(true); A.scream(.5); G.shake = .8; after(.55, () => { A.slam(); G.dip = .3; G.flick = .4; const i = G.aboard.indexOf(x); if (i >= 0) G.aboard.splice(i, 1); G.stains.push({ x: x.x, z: x.z, r: r() * 6, s: .8 }); G.turn = 0; }); };
  const tap = (x, y) => { if (!G.ev) return press(); let best = null, bd = Math.max(46, CAP.R.ch * .085); for (const p of line()) { const h = CAP.R.project([p.x, (p.d.h || 1.7) * .93, p.z]); if (!h) continue; const d = Math.hypot(h[0] - x, (h[1] - y) * .7); if (d < bd) { bd = d; best = p; } } choose(best); };
  const move = d => { if (!G.ev) return; const n = line().length; G.cursor = G.cursor < 0 ? (d > 0 ? 0 : n - 1) : (G.cursor + d + n) % n; A.click(); };

  const end = () => { G.phase = 'end'; G.br = null; G.vis = []; G.lampOut = null; const rec = G.score > save.best, was = save.best; save.games++; save.people += G.people; save.lift = Math.max(save.lift, G.lift); if (rec) save.best = G.score; CAP.Save.write(); G.result = { won: false, score: G.score, best: save.best, record: rec && was > 0, first: !was, short: rec ? 0 : was - G.score, people: G.people, out: G.out, lift: G.lift }; UI.push('over', G.result); UI.show('over'); if (rec && was) A.win(); };

  // ---- every frame ----
  const visitors = dt => {
    const door = G.phase === 'closing';
    for (const v of G.vis.slice()) {
      v.t = (v.t || 0) + dt;
      if (v.type === 'human') { if (v.shut) { v.z < -.8 ? (v.z += v.speed * 1.2 * dt, v.z = Math.min(v.z, -.8), stride(v, 2.6, dt)) : idle(v, dt); v.up = damp(v.up || 0, .8, 8, dt); continue; } const sp = v.dash ? 5.5 : v.speed; v.z += sp * dt; v.x *= 1 - Math.min(1, dt * (v.z > -2 ? 2 : .2)); stride(v, sp, dt); if (v.z > .3) board(v); continue; }
      const wait = !door && ((v.eyes && first('eyes') && v.z > -.8) || (first('mon') && !v.eyes && !G.vis.some(q => q.type === 'human') && v.z > -3.4) || (first('chase') && G.plan[0].type === 'chase' && v.z > -3.4));
      if (v.eyes) { if (door) { v.reveal = damp(v.reveal || 0, 1, 9, dt); idle(v, dt); continue; } if (v.z < -.75) { v.z += v.speed * dt; stride(v, v.speed, dt, true); } else { if (!v.asked) { v.asked = 1; A.voice(v.d.fem ? 1.5 : .9, 5, .06); v.wait = 0; } v.talk = v.wait < .7 ? 1 : 0; v.wait += dt; idle(v, dt); if (!wait && v.wait > 1.9 * pace() * easy() + .4) { lose('It got in'); return caught(v); } } continue; }
      if (v.kind === 'tall') G.lampOut = v.z + 1.4; if (v.kind === 'portrait') v.x = lerp(v.side * .7, 0, smooth(1 + v.z / 1.6)); if (!v.roar && v.z > -5) { v.roar = 1; v.kind === 'smiler' || v.kind === 'portrait' ? A.whisper(4) : A.growl(.3); }
      if (wait) { idle(v, dt); v.near = clamp(1 + v.z / 3.2); continue; } v.z += v.speed * dt; stride(v, v.speed, dt); v.near = clamp(1 + v.z / (v.kind === 'smiler' ? 6 : 3.2));
      if (door) v.z = Math.min(v.z, -.5); else if (v.z > -.25) { lose('It got in'); return caught(v); }
    }
  };
  const tick = dt => {
    G.pt = (G.pt || 0) + dt; G.press = Math.max(0, G.press - dt * 5); G.shake = Math.max(0, G.shake - dt * 1.7); G.dip = Math.max(0, G.dip - dt); G.yaw = damp(G.yaw, G.turn, 11, dt); if (Math.abs(G.yaw - G.turn) < .002) G.yaw = G.turn;
    for (const q of G.timers.slice()) if ((q[0] -= dt) < 0) { G.timers.splice(G.timers.indexOf(q), 1); q[1](); }
    for (const p of G.aboard) { p.t = (p.t || 0) + dt; if (p.walk && !p.off) { if (walkTo(p, ...p.walk[0], 3.1, dt)) { p.walk.shift(); if (!p.walk.length) p.walk = null; } continue; } if (p.off) continue; idle(p, dt); p.rot += wrap(PI - p.rot) * Math.min(1, dt * 6); p.hy = damp(p.hy || 0, p.shine || p.reveal ? wrap(Math.atan2(-.1 - p.x, 1.25 - p.z) - p.rot) : Math.sin(p.t * .43 + p.id * 2) * .42, 6, dt); if (p.shine || p.reveal) p.stareLock = 1; }
    const st = G.plan[0], e = G.ev, T = .55, B = .62;
    if (G.phase === 'ride') {
      if (e) { e.t += dt; e.p.shine = clamp((e.t - .45) * 3) * (G.lift > 4 && e.t % 1.5 > 1 ? 0 : 1); if (e.t > .6 && first('dark')) G.tip = Q.tips.dark; if (e.t > e.max && !first('dark') && !e.done) { e.done = 1; lose('Too slow'); G.aboard.splice(G.aboard.indexOf(e.p), 1); caught({ ...e.p, type: 'mon', kind: 'person' }); } }
      else if (G.lift > 2 && G.got > 2 && darkAt !== G.lift && G.swap && !st.home && G.rt < T + .15 && !G.aboard.some(p => p.walk)) { darkAt = G.lift; dark(); }
      else if (!G.turn && G.yaw < .25) G.rt += dt; G.scroll += dt * (e ? .5 : 4.2); G.speed = e ? .15 : 1.2;
      if (G.rt < T && !G.swap) { const k = G.rt / T; G.cy = 7 * k * k; G.showing = G.from; } else if (!G.swap) { G.swap = true; G.cy = -7; G.vis = []; shown(); } else { G.cy = -7 * (1 - Math.sin(clamp((G.rt - T) / B) * PI / 2)); if (G.rt > T + B) { G.cy = 0; G.phase = 'opening'; G.pt = 0; A.ding(); arrive[st.type](); G.outT = .35; } }
    } else if (G.phase === 'opening') { G.doors = smooth(G.pt / .42); if (G.pt > .42) { G.doors = 1; G.phase = st.home ? 'home' : 'open'; G.pt = 0; if (st.home) { pop('Lift full!', 'full'); A.win(); } else { const k = st.type === 'group' ? 'person' : st.type; if (first(k) && Q.tips[k]) G.tip = Q.tips[k]; } } }
    else if (G.phase === 'closing') { const hold = G.vis.some(v => v.dash); if (!(hold && G.doors < .6)) G.doors = Math.max(0, G.doors - dt / .26); if (G.doors <= 0) { A.slam(); const h = G.held; G.shake = Math.max(G.shake, h && h.z > -1.6 ? .8 : .25); if (h && h.z > -1.8) A.bang(.5); G.held = null; if (G.wrong) { A.bang(.5); lose(G.wrong); G.wrong = ''; } if (st.home) { G.lift++; G.got = 0; G.need = Q.need[G.lift - 1] || 12; bag = []; pop(`Lift ${G.lift}`, 'full'); } G.hearts > 0 ? go() : end(); } }
    else if (G.phase === 'home') { G.outT -= dt; const p = G.aboard.find(q => !q.off); if (p && G.outT < 0) { G.outT = .16; p.off = 1; p.walk = [[side(p) * 1.15, 2.3], [side(p) * 1.05, 1.3], [side(p) * .35, .1], [side(p) * r.range(.1, .8), -8]]; }
      for (const q of G.aboard.slice()) if (q.off) { walkTo(q, ...q.walk[0], 4.4, dt) && q.walk.length > 1 && q.walk.shift(); if (q.z < -.35) { G.aboard.splice(G.aboard.indexOf(q), 1); G.vis.push(q); G.score += Q.points.home * times(); A.count(true); } }
      for (const q of G.vis) walkTo(q, ...q.walk[0], 3.4, dt); if (!G.aboard.length && (G.lastOut = (G.lastOut || 0) + dt) > .55) { G.lastOut = 0; if (G.hearts < Q.hearts) { G.hearts++; pop('+1 heart', 'ok'); } G.phase = 'closing'; G.pt = 0; } }
    else if (G.phase === 'breach') { const b = G.br; b.t += dt; if (b.t > .5) G.doors = damp(G.doors, 0, 12, dt); if (b.t > 1.05 && !b.bit) { b.bit = 1; A.crunch(); G.vis = []; } if (b.t > 1.5) { G.doors = 0; G.turn = 0; G.yaw = 0; G.flick = .3; G.hearts > 0 ? go() : end(); } }
    if (['open', 'closing'].includes(G.phase)) visitors(dt);
    const near = G.vis.reduce((m, v) => v.type === 'mon' ? Math.max(m, clamp(1 + v.z / 10)) : m, 0); G.tension = damp(G.tension || 0, G.phase === 'breach' ? 1 : e ? .8 : Math.max(near * .9, G.hearts === 1 ? .3 : 0), 4, dt);
    A.update(dt, { moving: G.phase === 'ride', speed: G.speed || 0, tension: G.tension, music: e || G.phase === 'breach' ? 0 : G.phase === 'ride' ? 1 : .6, sour: e ? .9 : 0, water: W.cor && W.cor.th.water });
  };
  const sync = () => {
    const e = G.ev; UI.push('quick', { score: G.score, best: save.best, hearts: G.hearts, of: Q.hearts, times: times(), got: G.got, need: G.need, lift: G.lift, on: G.phase === 'open', tip: G.tip, dark: !!e, off: G.phase === 'breach' || G.phase === 'end', left: e ? +clamp(1 - e.t / e.max).toFixed(2) : 0 });
    UI.push('tags', e && !N.touch && G.yaw > .75 ? line().map((p, i) => { const q = CAP.R.project([p.x, (p.d.h || 1.7) + .16, p.z]); return q && { id: p.id, no: i + 1, x: +(q[0] / CAP.R.cw).toFixed(4), y: +(q[1] / CAP.R.ch).toFixed(4), s: G.cursor === i ? 'on' : '', key: '' }; }).filter(Boolean) : []);
  };
  G.quick = { tick, press, tap, move, sync, num: n => choose(line()[n - 1]) }; go(); G.rt = .54; Game.adopt(G); shown(); A.power(true); UI.reset(G); return G;
};
