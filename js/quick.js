// Quick ride: the game with one button. Let people in, shut monsters out, fill the lift. It only gets faster.
// At the doors there is only ever one button. What changes is the moment: shut, hold the doors, catch the lift, find the eyes.
// Between floors there is time to think: one passenger may not be a person, and you look at them one by one.
// It borrows the lift, the crowd and the monsters from the full game but keeps its own short set of rules here.
CAP.QUICK = {
  need: [3, 4, 5, 6, 7, 7, 8, 9], hearts: 3, step: 5, most: 5, // people to fill the lift, hearts, right answers for each extra multiplier, highest multiplier
  gentle: [1.4, 1.2], // monsters take this much longer in the first lifts
  pace: { base: 1.5, gain: .06, least: .55 }, // everybody's walk takes base times as long, then each lift is a little quicker, down to least of that
  heal: 2, // the first lifts always give a heart back. After that, only a lift without a mistake does
  points: { person: 10, shut: 10, close: 25, brink: 50, held: 30, brake: 30, eyes: 50, home: 5, spare: 50, fake: 60 },
  close: -2.3, brink: -1.5, grab: -.95, // how near a monster is when the doors start to shut: extra points, more points, or claws in the doors
  // each lift has its own floors, and some have their own light
  lifts: [{ name: 'The front lift', floors: ['hotel', 'ward'] }, { name: 'The service lift', floors: ['service', 'office'] }, { name: 'The school lift', floors: ['school', 'archive'] }, { name: 'The dark lift', floors: ['hotel', 'mall'], dark: 1 }, { name: 'The flooded lift', floors: ['flood', 'ward'] }, { name: 'The wrong lift', floors: ['wrong', 'service'] }],
  // what each lift adds to the ones before it: visitors, monsters, and trouble between floors
  deck: [['person', 'person', 'person', 'mon', 'mon', 'mon'], ['chase', 'group'], ['eyes'], ['waver', 'chase'], ['eyes', 'group']],
  kinds: [['long', 'runner', 'many'], ['tall', 'bent'], ['portrait', 'crawler'], ['backward', 'smiler'], ['still', 'porter']], trouble: ['pry', 'dark', 'brake'], // one of these in every lift from the third, in this order, then at random
  // from the second lift, one passenger in every lift is a fake. Each lift adds a way to tell. Phones keep to the first two signs and three people
  signs: ['mirror', 'eyes', 'pulse', 'colour'], crowd: 6, few: 3, small: 2, look: { base: 9, each: 5 },
  grim: ['widow', 'priest', 'pianist', 'blind'], // people in black stay away until lift 5
  // one passenger in the second lift, and in every odd one after it, is worth having. They always do what they say
  helpers: { nurse: 'The nurse gives you a heart.', guard: 'The guard stops one monster.', singer: 'The singer doubles your points.' },
  // one of two after every full lift. max: how often it can be taken in a ride
  perks: {
    heart: { name: 'Spare heart', text: 'One more heart, right now.', max: 2 }, slow: { name: 'Sticky floors', text: 'Monsters are slower.', max: 3 }, nerve: { name: 'Steel nerves', text: 'Close calls count from further away.', max: 1 }, tips: { name: 'Tip jar', text: 'Every person is worth 5 more.', max: 3 },
    bouncer: { name: 'Bouncer', text: 'Stops one monster in every lift.', max: 1 }, hands: { name: 'Steady hands', text: 'Snapped cables, jammed doors and blackouts are easier.', max: 1 }, photo: { name: 'Staff photo', text: 'One fewer suspect when the lamp turns red.', max: 1 }, short: { name: 'Short queue', text: 'Lifts fill up one person sooner.', max: 2 }, cool: { name: 'Cool head', text: 'A mistake only costs half your streak.', max: 1 },
  },
  // nothing explains itself. A hint comes when it is asked for, or after the same mistake twice running, or when a first meeting has waited this many seconds.
  // It says how to tell, and never who is who
  stuck: { miss: 2, wait: 7, look: 20, stay: 6 },
  hints: { ride: 'Let people in. Shut monsters out.', door: 'People look normal and walk straight in. {Tap} for anything else.', chase: 'Let the person in, then {tap}.', waver: 'Shut the doors only while its hand is down.', pry: '{Tap} as fast as you can.', brake: '{Tap} while the marker is in the green.', dark: 'Its eyes shine. {Pick} them.', choice: 'Take either one. You keep it for the whole ride.', 's-mirror': 'Look in the mirror.', 's-eyes': 'Watch their eyes for a moment.', 's-pulse': 'Check the pulse.', 's-colour': 'Check what they got in with.' },
  ranks: [[0, 'New hire'], [20, 'Lift operator'], [60, 'Night porter'], [140, 'Head porter'], [300, 'Caretaker'], [600, 'Night manager'], [1200, 'Owner of the building']], // by people let in, over every ride
};
CAP.rank = n => { const R = CAP.QUICK.ranks, i = R.reduce((m, q, j) => n >= q[0] ? j : m, 0), next = R[i + 1]; return { name: R[i][1], next: next ? next[1] : '', left: next ? next[0] - n : 0, k: next ? +((n - R[i][0]) / (next[0] - R[i][0])).toFixed(3) : 1 }; };
CAP.today = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
CAP.brag = r => `${r.day ? `Today’s ride in Capacity: ${r.score} points, lift ${r.lift}` : `I scored ${r.score} in Capacity and reached lift ${r.lift}`}. ${r.people} ${r.people === 1 ? 'person' : 'people'} let in, ${r.out} ${r.out === 1 ? 'monster' : 'monsters'} shut out. Can you beat it?`;
// seed: a number for a known ride. day: today's date, for the ride that is the same for everyone
CAP.quick = (seed, day = 0) => {
  const Q = CAP.QUICK, W = CAP.World, A = CAP.A, Game = CAP.Game, UI = CAP.UI, { clamp, damp, smooth, lerp } = CAP.V, { walkTo, stride, idle, wrap } = Game.kit, PI = Math.PI; seed = day || (seed ?? (Math.random() * 1e9) | 0);
  const r = CAP.rng(seed), D = CAP.Save.data, save = D.quick = { best: 0, games: 0, people: 0, lift: 1, seen: {}, miss: {}, ...D.quick }, today = save.day && save.day.id === day ? save.day.best : 0, target = day ? today : save.best;
  const mode = { name: 'Quick ride', rule: 'Let people in. Shut monsters out.', lamp: 1, torch: 0, limit: 1e9, speed: 1, fogMul: .45 };
  const G = { key: 'quick', mode, r, day, aboard: [], vis: [], met: [], stains: [], timers: [], plan: [], idx: 0, phase: 'ride', rt: 0, cy: -7, doors: 0, turn: 0, yaw: 0, pitch: 0, scroll: 0, shake: 0, dip: 0, flick: 0, red: 0, press: 0, floor: 99, ev: null, br: null, ins: null, jam: null,
    score: 0, hearts: Q.hearts, max: Q.hearts, streak: 0, lift: 0, got: 0, need: 3, people: 0, out: 0, tip: '', hint: null, topic: '', topicT: 0, cursor: -1, stops: 0, perks: {}, shield: 0, double: 0, slow: 0, left: [], fresh: new Set(), pick: null, why: '', by: '' };
  const has = k => G.perks[k] || 0, after = (t, f) => G.timers.push([t, f]), pace = () => Q.pace.base * Math.max(Q.pace.least, 1 / (1 + Q.pace.gain * (G.lift - 1))), easy = () => (Q.gentle[G.lift - 1] || 1) * (1 + .12 * has('slow')), times = () => Math.min(Q.most, 1 + Math.floor(G.streak / Q.step)) * (G.double ? 2 : 1), first = k => !save.seen[k], learn = k => { if (!save.seen[k]) { save.seen[k] = 1; CAP.Save.write(); } };
  let pops = 0; const pop = (text, kind = '') => UI.push('pop', { id: ++pops, text, kind }), gain = (n, text, kind) => { n *= times(); G.score += n; pop(`${text ? text + ' ' : ''}+${n}`, kind); };
  const right = () => { const was = times(); G.streak++; if (times() > was) { A.chime(); after(.35, () => pop(`${times()}× points`, 'up')); } }, met = k => { if (CAP.NOTES[k] && !D.notes[k]) G.fresh.add(k); };
  // ---- hints: only when asked for, or when somebody is stuck ----
  const topicNow = () => { const e = G.ev, w = G.vis[0], t = G.plan[0] && G.plan[0].type; return G.phase === 'choice' ? 'choice' : G.jam ? 'pry' : e ? (e.type === 'fake' ? 's-' + e.sign : e.type) : !['opening', 'open', 'closing'].includes(G.phase) ? 'ride' : w && w.kind === 'waver' ? 'waver' : t === 'chase' && G.vis.some(v => v.type === 'mon' && v.z > -9) ? 'chase' : 'door'; };
  const solved = () => { save.miss[G.topic] = 0; }, hint = (asked = true) => { const k = topicNow(); G.hint = { k, asked, text: Q.hints[k], t: Q.stuck.stay }; if (asked) A.click(); };
  const stuck = dt => { const k = topicNow(), S = Q.stuck; if (k !== G.topic) { G.topic = k; G.topicT = 0; G.helped = false; if (G.hint && G.hint.k !== k) G.hint = null; } G.topicT += dt; if (G.hint && (G.hint.t -= dt) < 0) G.hint = null; if (G.helped || G.hint || ['ride', 'choice'].includes(k)) return; const again = (save.miss[k] || 0) >= S.miss, held = ['door', 'chase'].includes(k) || first(k); if ((again && G.topicT > .6) || (held && G.topicT > (k.startsWith('s-') ? S.look : S.wait))) { G.helped = true; hint(false); } };
  const noteOf = m => m.fake ? 'mimic' : m.extra ? 'stow' : m.eyes ? 'turner' : m.kind, lose = why => { save.miss[G.topic] = (save.miss[G.topic] || 0) + 1; G.clean = 0; G.streak = has('cool') ? G.streak >> 1 : 0; G.hearts--; G.why = why; G.by = ''; G.countFlash = -1; pop(why, 'bad'); A.count(false); N.rumble(1, .5); };

  // ---- who comes next ----
  // every lift deals from its own shuffle, so today's ride brings everyone the same visitors in the same order
  let deal, bag, kinds = [], last = '', floorNo, helper, trouble; const here = () => Q.lifts[(G.lift - 1) % Q.lifts.length], floors = () => here().floors, upTo = L => L.slice(0, G.lift).flat();
  const nextLift = () => {
    G.lift++; G.got = 0; G.clean = 1; G.double = 0; deal = CAP.rng(seed * 13 + G.lift * 7919); bag = []; floorNo = 0; G.need = Math.max(3, (Q.need[G.lift - 1] || 10) - has('short')); if (has('bouncer')) G.shield = Math.max(1, G.shield);
    const dim = here().dark; mode.lamp = dim ? .2 : 1; mode.torch = dim ? 2.4 : 0; mode.fogMul = G.lift < 3 || dim ? .45 : .7;
    helper = G.lift === 2 || (G.lift > 2 && G.lift % 2) ? { role: G.lift === 2 ? 'guard' : deal.pick(Object.keys(Q.helpers)), n: deal.int(0, 1) } : null; kinds = [];
    const T = Q.trouble, one = T[G.lift - 3] || deal.pick(T); trouble = G.lift < 2 ? [] : G.lift < 3 ? [['fake', .7]] : [[one, .35], ['fake', .7]]; trouble = trouble.map(([k, at]) => [k, Math.max(k === 'dark' ? 3 : 2, Math.round(at * G.need))]);
  };
  const draw = () => { // a shuffled hand, so there is never a long run of the same thing
    if (!bag.length) { bag = deal.shuffle(upTo(Q.deck)); if (G.lift === 1) bag = ['person', 'mon', 'person', 'mon', 'person', 'mon']; else if (!day) for (const k of ['chase', 'eyes', 'waver']) if (first(k) && bag.includes(k)) { bag.splice(bag.indexOf(k), 1); bag.unshift(k); break; } }
    return bag.shift();
  };
  const card = () => {
    if (G.got >= G.need) return { type: 'home', theme: 'lobby', seed: 5, note: null, home: true }; const F = floors(), due = helper && floorNo >= (G.lift > 2 ? 2 : 1), type = due ? 'person' : draw(), theme = F[floorNo++ % F.length], s = { type, theme, seed: deal.int(1, 9999), note: null };
    if (type === 'mon') { if (!kinds.length) kinds = deal.shuffle((Q.kinds[G.lift - 1] || []).slice()).concat(deal.shuffle(upTo(Q.kinds.slice(0, G.lift - 1)))); if (kinds[0] === last && kinds.length > 1) kinds.push(kinds.shift()); last = s.kind = theme === 'flood' && deal.chance(.5) ? 'drowned' : kinds.shift(); } if (type === 'person' && helper && (due || helper.n-- <= 0)) { s.role = helper.role; helper = null; } return s;
  };
  const person = (z, t, o = {}, role) => { const used = new Set(['dog', ...Object.keys(Q.helpers), ...(G.lift < 5 ? Q.grim : []), ...G.aboard.map(p => p.role)]), p = CAP.makePerson(r, used, role); Object.assign(p, { type: 'human', z, speed: -z / (t * pace()), x: r.range(-.2, .2), ph: 0 }, o); G.vis.push(p); return p; };
  const monster = (k, z, t, o = {}) => { const m = { type: 'mon', kind: k, z, speed: -z / (t * pace() * easy()), x: 0, rot: 0, ph: 0, t: r() * 9, ...o }; if (k === 'portrait') m.side = r.pick([-1, 1]); if (k === 'crawler') m.noShadow = true; if (k === 'drowned') Object.assign(m, { y: -1.75, hidden: true, noShadow: true }); if (k === 'still' || k === 'porter') m.hop = .5; G.vis.push(m); return m; };
  const arrive = { // seconds are how long the walk to the doors takes
    person(s) { person(-7, 2.1, {}, s.role); }, group() { person(-6, 2); person(-8.4, 2.8); },
    mon(s) { if (G.left.length && !day && G.lift > 1 && r.chance(.6)) { const p = G.left.shift(); after(.5, () => pop('You left them behind', 'bad')); return monster('returned', -7.5, 2.8, { d: p.d }); } const k = s.kind; monster(k, k === 'runner' ? -11 : -8, k === 'runner' ? 1.9 : 2.5); },
    chase() { person(-6.5, 1.9); monster(G.lift > 2 && r.chance(.4) ? 'crawler' : 'runner', -11, 3.1); },
    eyes() { const p = person(-7, 2.2); Object.assign(p, { type: 'mon', kind: 'person', eyes: 1, blackEyes: true, stareLock: 1, mute: 1 }); },
    waver() { monster('waver', -4.3, 1, { wt: 0, wave: 1, x: .1 }); }, home() { },
  };
  const slot = L => L.find(i => !G.aboard.some(p => p.slot === i)), side = p => p.x >= 0 ? 1 : -1;

  // ---- the ride ----
  const shown = () => { const s = G.plan[0]; W.setCorridor(s.theme, s.seed, s.note); G.dawn = s.home ? 1 : 0; };
  const go = () => { G.phase = 'ride'; G.rt = 0; G.swap = false; G.ev = null; G.br = null; G.jam = null; G.grab = null; G.tip = ''; G.stops++; G.from = G.floor; G.floor -= r.int(1, 3); if (G.floor < 1 && G.from >= 1) G.floor = 99; G.plan = [card()]; G.plan.push({ theme: floors()[floorNo % 2] }); G.lampOut = null; };
  const shut = () => { if (G.phase === 'open') { G.phase = 'closing'; G.pt = 0; } };
  const help = { nurse() { if (G.hearts < G.max) { G.hearts++; pop('+1 heart', 'hot'); } else gain(Q.points.spare, 'Full hearts', 'hot'); }, guard() { G.shield++; pop('The guard is with you', 'hot'); }, singer() { G.double = 1; pop('Double points!', 'hot'); } };
  const board = p => { p.slot = slot(W.ORDER) ?? 0; p.walk = [[side(p) * .75, .7], [side(p) * 1.15, 1.7], [side(p) * 1.15, 2.4], W.SLOTS[p.slot].slice()]; G.vis.splice(G.vis.indexOf(p), 1); G.aboard.push(p); G.got++; G.people++; learn('person'); right(); gain(Q.points.person + 5 * has('tips'), '', 'ok'); A.count(true); if (help[p.role]) { learn(p.role); A.bell(); after(.3, help[p.role]); } if (!G.vis.length) shut(); };
  // something reached you. A guard or a bouncer takes the blow if you have one
  const hurt = (m, why) => {
    met(noteOf(m)); G.ev = null; G.jam = null; G.grab = null; G.held = null; G.ins = null; G.tip = ''; if (m.extra || m.fake) { const i = G.aboard.findIndex(p => p.id === m.id); if (i >= 0) G.aboard.splice(i, 1); A.power(true); }
    if (G.shield > 0) { G.shield--; const g = G.aboard.findIndex(p => p.role === 'guard'); if (g >= 0) { const p = G.aboard.splice(g, 1)[0]; G.stains.push({ x: p.x, z: p.z, r: r() * 6, s: .8 }); } pop(g >= 0 ? 'The guard stopped it' : 'The bouncer stopped it', 'hot'); A.scream(.5); A.slam(); G.shake = 1.1; G.flick = .4; G.dip = .2; G.turn = 0; G.vis = G.vis.filter(v => v.type === 'human'); G.vis.forEach(v => { v.shut = 1; }); if (G.phase !== 'ride') { G.doors = Math.min(G.doors, .5); G.phase = 'closing'; G.pt = 0; } else G.doors = 0; return; }
    lose(why); G.by = noteOf(m); G.phase = 'breach'; G.turnedAt = G.yaw > .5; G.turn = G.turnedAt ? 1 : 0; G.br = { t: 0, mon: { ...m, hidden: false, y: 0, reveal: 1 }, v: [], dead: false, turned: G.turnedAt }; A.hit(); after(.15, () => A.scream(1)); G.shake = 1; UI.clear();
  };
  const press = () => {
    const e = G.ev; if (G.phase === 'choice') return G.cursor < 0 ? move(1) : choosePerk(G.cursor); if (G.jam) { G.jam.n++; A.thud(.5); G.press = 1; G.shake = Math.max(G.shake, .35); N.rumble(.3, .05); return; } if (e && e.type === 'brake') return pull(e); if (e && e.type === 'fake') return look(e.i + 1); if (e) { if (G.cursor >= 0) choose(line()[G.cursor]); return; }
    if (G.phase !== 'open') return; const P = G.vis.filter(v => v.type === 'human'), far = P.filter(v => v.z < -1.5), M = G.vis.filter(v => v.type === 'mon').sort((a, b) => b.z - a.z), m = M[0];
    if (m && m.kind === 'waver' && m.wave > .5) { if (first('waver')) return A.buzz(); m.rush = 1; A.scream(.6); G.flick = .4; G.tip = ''; return; } // it wanted you to look away
    G.press = 1; A.click(); N.rumble(.4, .08); for (const p of P) if (!far.includes(p)) p.dash = true;
    if (far.length) { far.forEach(p => { p.shut = 1; G.left.push(p); }); G.wrong = help[far[0].role] ? `That was ${far[0].label}` : 'That was a person'; } else if (m) {
      G.held = m; solved(); met(noteOf(m)); learn(m.eyes ? 'eyes' : m.kind === 'waver' ? 'waver' : G.plan[0].type === 'chase' ? 'chase' : 'mon'); right(); G.out++; if (m.eyes) A.turn(); const near = !m.eyes && m.kind !== 'waver', P = Q.points;
      if (near && G.lift > 1 && m.z > Q.grab) G.grab = m; else if (near && m.z > Q.brink) { gain(P.brink, 'So close!', 'hot'); G.slow = .42; } else if (near && m.z > Q.close - .9 * has('nerve')) gain(P.close, 'Close!', 'hot'); else gain(P.shut, '', 'ok');
    }
    G.tip = ''; shut();
  };

  // ---- claws in the doors: press fast ----
  const jam = (mon, seen) => { const k = CAP.WARDROBE[mon.kind], n = Math.min(10, 5 + G.lift * .6) * (has('hands') ? .65 : 1); G.jam = { mon, n: 0, need: seen ? Math.round(n) : 6, t: 0, max: seen ? 5.5 : 16, force: 1, look: k ? { skin: k.d.skin, rot: 1 } : null }; A.slam(); A.scream(.5); G.shake = .8; };
  const jamTick = (dt, done) => { const j = G.jam; j.t += dt; j.n = Math.max(0, j.n - dt * 1.2); j.force = 1 + j.t * .3; G.doors = damp(G.doors, clamp(.17 - j.n / j.need * .13 + j.t * .008, .02, .24), 12, dt); G.shake = Math.max(G.shake, .22); if (j.n >= j.need - .5) { learn('pry'); solved(); G.doors = 0; G.jam = null; G.tip = ''; A.slam(); A.scream(.45); G.shake = .9; right(); gain(Q.points.held, 'Held!', 'hot'); done(); } else if (j.t > j.max) hurt(j.mon, 'It got in'); };

  // ---- the cable snaps: press while the marker is in the green ----
  const snap = () => { const f = first('brake'); G.ev = { type: 'brake', t: 0, ph: -PI / 2, pos: 0, miss: 0, floor: G.floor, sp: (f ? 1.2 : Math.min(2.3, 1.35 + .09 * G.lift)), c: r.range(.38, .74), w: (f ? .32 : .26) * (has('hands') ? 1.5 : 1), max: f ? 1e9 : 9 }; A.snap(); G.shake = 1.2; };
  const pull = e => { if (e.t < .35) return; G.press = 1; if (Math.abs(e.pos - e.c) <= e.w / 2) { learn('brake'); solved(); G.ev = null; G.floor = e.floor; G.tip = ''; A.brake(true); G.shake = 1.3; right(); gain(Q.points.brake, 'It holds!', 'hot'); return; } A.brake(false); G.shake = 1; e.sp *= 1.08; if (++e.miss > 2) crash(e); else pop('Missed', 'bad'); };
  const crash = e => { G.ev = null; G.floor = e.floor; G.tip = ''; A.slam(); A.thud(2); G.shake = 2; G.dip = 1; lose('The lift hit hard'); if (G.hearts <= 0) { G.stopped = 1; after(1.1, end); } };

  // ---- lights out: one passenger too many, and only their eyes show ----
  const line = () => G.aboard.filter(p => !p.walk).sort((a, b) => b.x - a.x);
  // on a tall, narrow screen it stands near the middle, where it can be seen
  const dark = () => { const s = slot(r.shuffle(CAP.R.asp < 1 ? [1, 2] : [0, 1, 2, 3])); if (s == null) return false; const used = new Set(['dog', 'child', 'old', ...Object.keys(Q.helpers), ...G.aboard.map(p => p.role)]), p = CAP.makePerson(r, used), q = W.SLOTS[s]; Object.assign(p, { slot: s, x: q[0], z: q[1], rot: PI, extra: 1, shine: 0 }); G.aboard.push(p); G.ev = { type: 'dark', t: 0, max: 5 * Math.max(1, pace()) * (has('hands') ? 1.5 : 1), p }; G.turn = 1; G.cursor = -1; A.power(false); after(.5, () => A.whisper(4)); };
  const choose = p => {
    const e = G.ev; if (!e || e.type !== 'dark' || e.done || e.t < .5 || !p) return; const x = e.p; e.done = 1; G.tip = ''; if (p !== x) return hurt({ ...x, type: 'mon', kind: 'person' }, 'Wrong one');
    learn('dark'); solved(); met('stow'); right(); gain(Q.points.eyes, 'Got it!', 'hot'); G.out++; G.ev = null; x.shine = 0; x.reveal = 1; x.reach = 1; A.power(true); A.scream(.5); G.shake = .8; after(.55, () => { A.slam(); G.dip = .3; G.flick = .4; const i = G.aboard.indexOf(x); if (i >= 0) G.aboard.splice(i, 1); G.stains.push({ x: x.x, z: x.z, r: r() * 6, s: .8 }); if (G.stains.length > 9) G.stains.shift(); G.turn = 0; });
  };
  // ---- the lamp turns red: one of the people you let in is not a person. Look at them one by one, then throw it out ----
  const TRUE = ['child', 'blind', 'dog', ...Object.keys(Q.helpers)], ready = () => G.ins && !G.ins.next && !G.ins.bye && G.ins.k > .9;
  const fake = () => {
    const lite = !!N.touch && !N.pad, all = G.aboard.filter(p => !p.extra), can = all.filter(p => !TRUE.includes(p.role) && CAP.ITEM[p.item]); if (!can.length || all.length < 2) return false;
    const signs = Q.signs.slice(0, Math.min(G.lift - 1, lite ? Q.small : 9)), fresh = signs.find(k => first('s-' + k)), sign = fresh || r.pick(signs), p = r.pick(can), n = Math.max(2, (lite ? Q.few : Q.crowd) - has('photo'));
    p.fake = 1; p.mimic = true; p.tells = { [sign]: 1 }; p.mirrorHide = r.chance(.5); if (sign === 'pulse') p.bpm = 0; if (sign === 'colour') { p.acc = r.pick(Object.keys(CAP.ACC).filter(k => k !== p.acc0)); p.d = { ...p.d, accent: CAP.ACC[p.acc] }; }
    // dark glasses would look like black eyes, so the blind man sits that one out
    const list = [p, ...r.shuffle(all.filter(q => q !== p && !(q.role === 'blind' && sign === 'eyes'))).slice(0, n - 1)].sort((a, b) => b.x - a.x); G.ev = { type: 'fake', t: 0, p, list, i: 0, sign, signs, fresh, max: fresh ? 1e9 : (Q.look.base + Q.look.each * list.length) * (has('hands') ? 1.3 : 1) };
    G.turn = 1; A.alarm(); G.tip = `One of these ${list.length} is not a person.`;
  };
  const look = i => { const e = G.ev; if (!e || e.type !== 'fake' || !ready()) return; const n = e.list.length; e.i = (i + n) % n; if (e.list[e.i] !== G.ins.p) { G.ins.next = e.list[e.i]; A.click(); } };
  const out = () => {
    const e = G.ev; if (!e || e.type !== 'fake' || !ready() || G.ins.t < .3) return; const x = e.p; G.press = 1; if (G.ins.p !== x) return hurt({ ...x, type: 'mon', kind: 'person' }, `That was ${G.ins.p.label}`);
    learn('s-' + e.sign); solved(); met('mimic'); right(); gain(Q.points.fake, 'Fake!', 'hot'); G.out++; G.ev = null; G.tip = ''; x.blackEyes = false; x.reveal = 1; x.reach = 1; G.ins.bye = 1; A.scream(.5); G.shake = .8; after(.7, () => { A.slam(); G.dip = .35; G.flick = .4; const i = G.aboard.indexOf(x); if (i >= 0) G.aboard.splice(i, 1); G.stains.push({ x: x.x, z: x.z, r: r() * 6, s: .8 }); if (G.stains.length > 9) G.stains.shift(); G.ins = null; G.turn = 0; });
  };
  const checking = (e, dt) => { // the lift waits while you look
    if (e.t > 1.5 && !G.ins) G.ins = { p: e.list[0], k: 0, t: 0 }; const s = G.ins; if (!s) return; if (s.next) { s.k -= dt * 5; if (s.k <= 0) { s.p = s.next; s.next = null; s.k = 0; s.t = 0; } } else { s.k = Math.min(1, s.k + dt * 3.2); if (s.k > .5) s.t += dt; }
    if (e.t > e.max) hurt({ ...e.p, type: 'mon', kind: 'person' }, 'Too slow');
  };
  const start = { dark, fake, brake: snap, pry() { G.ev = { type: 'pry', t: 0 }; jam({ kind: 'runner', type: 'mon', x: 0, z: -.5, t: 0 }, !first('pry')); } };

  // ---- a full lift: take one of two things along ----
  const offer = () => { const L = CAP.rng(seed * 17 + G.lift * 101).shuffle(Object.keys(Q.perks).filter(k => has(k) < Q.perks[k].max)).slice(0, 2); if (L.length < 2) return leave(); G.pick = L; G.phase = 'choice'; G.pt = 0; G.cursor = -1; }, leave = () => { G.phase = 'closing'; G.pt = 0; };
  const choosePerk = i => { const k = G.pick && G.pick[i]; if (!k || G.pt < .45) return; G.perks[k] = has(k) + 1; if (k === 'heart') { G.max++; G.hearts++; } G.pick = null; G.cursor = -1; A.bell(); pop(Q.perks[k].name, 'hot'); leave(); };

  const tap = (x, y) => { if (G.phase === 'choice') return; if (!G.ev || G.ev.type !== 'dark') return G.ev && G.ev.type === 'fake' ? look(G.ev.i + 1) : press(); let best = null, bd = Math.max(46, CAP.R.ch * .085); for (const p of line()) { const h = CAP.R.project([p.x, (p.d.h || 1.7) * .93, p.z]); if (!h) continue; const d = Math.hypot(h[0] - x, (h[1] - y) * .7); if (d < bd) { bd = d; best = p; } } choose(best); };
  const move = d => { if (G.ev && G.ev.type === 'fake') return look(G.ev.i + d); const n = G.phase === 'choice' ? 2 : G.ev && G.ev.type === 'dark' ? line().length : 0; if (!n) return; G.cursor = G.cursor < 0 ? (d > 0 ? 0 : n - 1) : (G.cursor + d + n) % n; A.click(); };

  const end = () => {
    if (G.phase === 'end') return; G.phase = 'end'; G.br = null; G.ev = null; G.jam = null; G.vis = []; G.lampOut = null; const rec = G.score > target, was = CAP.rank(save.people).name; save.games++; save.people += G.people; save.lift = Math.max(save.lift, G.lift); save.best = Math.max(save.best, G.score);
    if (day) { const y = new Date(Math.floor(day / 10000), Math.floor(day / 100) % 100 - 1, day % 100 - 1), d = save.day; save.day = d && d.id === day ? { ...d, best: Math.max(d.best, G.score) } : { id: day, best: G.score, run: d && d.id === CAP.today(y) ? d.run + 1 : 1 }; }
    for (const k of G.fresh) D.notes[k] = 1; CAP.Save.write(); CAP.Save.feats(); const rank = CAP.rank(save.people);
    G.result = { won: false, score: G.score, best: day ? save.day.best : save.best, record: rec && target > 0, first: !target, short: rec ? 0 : target - G.score, people: G.people, out: G.out, lift: G.lift, day, run: day ? save.day.run : 0, by: G.by ? CAP.NOTES[G.by][0] : '', why: G.why, fresh: [...G.fresh].map(k => CAP.NOTES[k][0]), rank, up: rank.name !== was }; UI.push('over', G.result); UI.show('over'); if (rec && target) A.win();
  };

  // ---- every frame ----
  const visitors = dt => {
    const door = G.phase === 'closing', type = G.plan[0].type;
    for (const v of G.vis.slice()) {
      if (!['open', 'closing'].includes(G.phase)) return; v.t = (v.t || 0) + dt;
      if (v.type === 'human') { if (v.shut) { v.z < -.8 ? (v.z += v.speed * 1.2 * dt, v.z = Math.min(v.z, -.8), stride(v, 2.6, dt)) : idle(v, dt); v.up = damp(v.up || 0, .8, 8, dt); continue; } const sp = v.dash ? 5.5 : v.speed; v.z += sp * dt; v.x *= 1 - Math.min(1, dt * (v.z > -2 ? 2 : .2)); stride(v, sp, dt); if (v.z > .3) board(v); continue; }
      const wait = !door && ((v.eyes && first('eyes') && v.z > -.8) || (first('mon') && !v.eyes && !G.vis.some(q => q.type === 'human') && v.z > -3.4) || (first('chase') && type === 'chase' && v.z > -3.4));
      if (v.eyes) { if (door) { v.reveal = damp(v.reveal || 0, 1, 9, dt); idle(v, dt); continue; } if (v.z < -.75) { v.z += v.speed * dt; stride(v, v.speed, dt, true); } else { if (!v.asked) { v.asked = 1; A.voice(v.d.fem ? 1.5 : .9, 5, .06); v.wait = 0; } v.talk = v.wait < .7 ? 1 : 0; v.wait += dt; idle(v, dt); if (!wait && v.wait > 1.9 * pace() * easy() + .4) return hurt(v, 'It got in'); } continue; }
      if (v.kind === 'waver') { // hand up: it steps closer, and shutting the doors sets it off. Hand down: shut them
        if (v.rush) { v.wave = damp(v.wave, 0, 10, dt); v.near = damp(v.near || 0, 1, 9, dt); v.z += 13 * dt; v.x = damp(v.x, 0, 6, dt); stride(v, 6, dt); if (v.z > -.45) return hurt(v, 'Its hand was up'); continue; }
        if (door) { v.wave = damp(v.wave, 0, 9, dt); idle(v, dt); continue; } const L = .55 + .45 * pace(); v.wt += dt / L; const up = v.wt % 2.5 < 1.3; v.wave = damp(v.wave, up ? 1 : 0, 12, dt); if (up && !v.was && v.wt > 1) { v.step = first('waver') && v.z > -3.2 ? 0 : 1; A.creak(); } v.was = up; if (v.step > 0) { const d = Math.min(v.step, 3.2 * dt); v.step -= d; v.z += d; stride(v, 2, dt); } else idle(v, dt); v.near = clamp(1 + v.z / 4); if (v.z > -.9) return hurt(v, 'It got in'); continue;
      }
      if (v.kind === 'tall') G.lampOut = v.z + 1.4; if (v.kind === 'portrait') v.x = lerp(v.side * .7, 0, smooth(1 + v.z / 1.6)); if (!v.roar && v.z > -5) { v.roar = 1; ['smiler', 'portrait', 'still', 'porter'].includes(v.kind) ? A.whisper(4) : A.growl(.3); }
      if (v.kind === 'drowned') { G.rip = (G.rip || 0) - dt; if (G.rip < 0 && v.y < -.1) { G.rip = .16; (G.ripples = G.ripples || []).push({ x: v.x + r.range(-.15, .15), z: v.z, r: .3, a: .6 }); } if (v.hidden && v.z > -6.6) { v.hidden = false; A.step(.7, 0, 1); } v.y = -1.75 * smooth((-v.z - 4.2) / 2.4); }
      if (wait) { idle(v, dt); v.near = clamp(1 + v.z / 3.2); continue; }
      if (v.hop) { v.hopT = (v.hopT ?? .25) - dt; if (v.hopT < 0 && !door) { v.hopT = v.hop * pace(); v.z += v.speed * v.hopT; v.pose = (v.pose || 0) + 1.7; G.flick = .16; G.black = .1; A.step(.3, 0, 2); } } else { v.z += v.speed * dt; stride(v, v.speed, dt); }
      v.near = clamp(1 + v.z / (v.kind === 'smiler' ? 6 : 3.2)); if (door) v.z = Math.min(v.z, -.5); else if (v.z > -.25) return hurt(v, 'It got in');
    }
  };
  const closed = () => { G.doors = 0; G.held = null; if (G.wrong) { A.bang(.5); lose(G.wrong); G.wrong = ''; } if (G.plan[0].home) { nextLift(); pop(`Lift ${G.lift}. ${here().name}`, 'lift'); } G.hearts > 0 ? go() : end(); };
  const tick = real => {
    let dt = real; if (G.slow > 0) { G.slow -= real; dt *= .28; } G.pt = (G.pt || 0) + dt; G.press = Math.max(0, G.press - dt * 5); G.shake = Math.max(0, G.shake - dt * 1.7); G.dip = Math.max(0, G.dip - dt); G.yaw = damp(G.yaw, G.turn, 11, dt); if (Math.abs(G.yaw - G.turn) < .002) G.yaw = G.turn;
    for (const q of G.timers.slice()) if ((q[0] -= dt) < 0) { G.timers.splice(G.timers.indexOf(q), 1); q[1](); } if (G.phase === 'end') return A.update(dt, { moving: false, speed: 0, tension: 0, music: .6, sour: 0 });
    for (const p of G.aboard) { p.t = (p.t || 0) + dt; if (p.walk && !p.off) { if (walkTo(p, ...p.walk[0], 3.1, dt)) { p.walk.shift(); if (!p.walk.length) p.walk = null; } continue; } if (p.off) continue; idle(p, dt); p.rot += wrap(PI - p.rot) * Math.min(1, dt * 6); p.hy = damp(p.hy || 0, p.shine || p.reveal || (G.ins && G.ins.p === p) ? wrap(Math.atan2(-.1 - p.x, 1.25 - p.z) - p.rot) : Math.sin(p.t * .43 + p.id * 2) * .42, 6, dt); const eyed = G.ins && G.ins.p === p; p.stareLock = p.shine || p.reveal || eyed ? 1 : 0; const dull = G.ins && !eyed ? 1 - .72 * G.ins.k : 1; p.tint = dull < 1 ? [dull, dull, dull] : undefined; p.blackEyes = !!(eyed && !p.reveal && p.tells.eyes && G.ins.t > .7 && (G.ins.t - .7) % 2 < 1.35); }
    stuck(dt); const st = G.plan[0], e = G.ev, T = .8, B = .95, fall = e && e.type === 'brake', lamp = e && e.type === 'fake' && !G.ins; G.red = damp(G.red, fall ? 1 : lamp ? .6 : 0, fall ? 12 : 5, dt);
    if (G.phase === 'ride') {
      if (e) {
        e.t += dt; if (fall) { e.ph += dt * e.sp; e.pos = .5 + .5 * Math.sin(e.ph); G.floor = Math.floor(Math.random() * 90 + 9); G.shake = Math.max(G.shake, .35); if (e.t > e.max) crash(e); }
        else if (e.type === 'pry') { G.jam.mon.t += dt; jamTick(dt, () => { G.ev = null; }); }
        else if (e.type === 'fake') checking(e, dt);
        else { e.p.shine = clamp((e.t - .45) * 3) * (G.lift > 4 && e.t % 1.5 > 1 ? 0 : 1); if (e.t > .6 && first('dark')) G.tip = 'Somebody extra got in.'; if (e.t > e.max && !first('dark') && !e.done) { e.done = 1; hurt({ ...e.p, type: 'mon', kind: 'person' }, 'Too slow'); } }
      } else if (!G.stopped && G.swap && G.rt < T + .15 && (!st.home || (trouble = trouble.filter(q => q[0] === 'fake'))) && trouble.length && G.got >= trouble[0][1]) { if (!G.aboard.some(p => p.walk) && !G.turn && !G.ins && G.yaw < .1) { const q = trouble[0]; if (start[q[0]]() === false) q[1]++; else trouble.shift(); } } // everyone finds their place first, and you face the doors again
      else if (!G.stopped && !G.turn && G.yaw < .25) G.rt += dt;
      if (G.phase !== 'ride') return; const ev = G.ev; G.scroll += dt * (fall ? 15 : ev ? .5 : 4.2); G.speed = fall ? 5 : ev ? .15 : 1.2;
      if (G.rt < T && !G.swap) { const k = G.rt / T; G.cy = 7 * k * k; } else if (!G.swap) { G.swap = true; G.cy = -7; G.vis = []; shown(); } else { G.cy = -7 * (1 - Math.sin(clamp((G.rt - T) / B) * PI / 2)); if (G.rt > T + B) { G.cy = 0; G.phase = 'opening'; G.pt = 0; A.ding(); arrive[st.type](st); G.outT = .35; } }
    } else if (G.phase === 'opening') { G.doors = smooth(G.pt / .6); if (G.pt > .6) { G.doors = 1; G.phase = st.home ? 'home' : 'open'; G.pt = 0; if (st.home) { pop('Lift full!', 'full'); A.win(); } } }
    else if (G.phase === 'closing') { const hold = G.vis.some(v => v.dash); if (!(hold && G.doors < .6)) G.doors = Math.max(0, G.doors - dt / .26); if (G.grab && G.doors < .2) { const m = G.grab; G.grab = null; m.z = -.5; G.phase = 'jam'; jam(m, !first('pry')); } else if (G.doors <= 0) { A.slam(); const h = G.held; G.shake = Math.max(G.shake, h && h.z > -1.6 ? .8 : .25); if (h && h.z > -1.8) A.bang(.5); closed(); } }
    else if (G.phase === 'jam') { G.jam.mon.t += dt; jamTick(dt, closed); }
    else if (G.phase === 'home') {
      G.outT -= dt; const p = G.aboard.find(q => !q.off); if (p && G.outT < 0) { G.outT = .16; p.off = 1; p.walk = [[side(p) * 1.15, 2.3], [side(p) * 1.05, 1.3], [side(p) * .35, .1], [side(p) * r.range(.1, .8), -8]]; }
      for (const q of G.aboard.slice()) if (q.off) { walkTo(q, ...q.walk[0], 4.4, dt) && q.walk.length > 1 && q.walk.shift(); if (q.z < -.35) { G.aboard.splice(G.aboard.indexOf(q), 1); G.vis.push(q); G.score += Q.points.home * times(); A.count(true); } }
      for (const q of G.vis) walkTo(q, ...q.walk[0], 3.4, dt); if (!G.aboard.length && (G.lastOut = (G.lastOut || 0) + dt) > .55) { G.lastOut = 0; if (G.clean) pop('Perfect lift!', 'hot'); if (G.hearts < G.max && (G.clean || G.lift <= Q.heal)) { G.hearts++; pop('+1 heart', 'ok'); } offer(); }
    } else if (G.phase === 'choice') { for (const q of G.vis.slice()) if (walkTo(q, ...q.walk[0], 3.4, dt)) G.vis.splice(G.vis.indexOf(q), 1); }
    else if (G.phase === 'breach') { const b = G.br; b.t += dt; if (b.t > .5) G.doors = damp(G.doors, 0, 12, dt); if (b.t > 1.05 && !b.bit) { b.bit = 1; A.crunch(); G.vis = []; } if (b.t > 1.5) { G.doors = 0; G.turn = 0; G.yaw = 0; G.flick = .3; G.hearts > 0 ? go() : end(); } }
    if (['open', 'closing'].includes(G.phase)) visitors(dt);
    const near = G.vis.reduce((m, v) => v.type === 'mon' ? Math.max(m, clamp(1 + v.z / 10)) : m, 0); G.tension = damp(G.tension || 0, G.phase === 'breach' || G.jam ? 1 : G.ev ? .8 : Math.max(near * .9, G.hearts === 1 ? .3 : 0), 4, dt);
    A.update(dt, { moving: G.phase === 'ride', speed: G.speed || 0, tension: G.tension, music: G.ev || G.jam || G.phase === 'breach' ? 0 : G.phase === 'ride' ? 1 : .6, sour: G.ev ? .9 : 0, water: W.cor && W.cor.th.water });
  };
  const sync = () => {
    const e = G.ev, see = e && e.type === 'fake' && G.ins ? G.ins.next || G.ins.p : null, j = G.jam, dim = !!e && e.type === 'dark', fall = !!e && e.type === 'brake', gauge = j ? { k: 'push', v: +Math.min(1, j.n / j.need).toFixed(3) } : fall ? { k: 'brake', v: +e.pos.toFixed(3), a: +(e.c - e.w / 2).toFixed(3), w: +e.w.toFixed(3) } : null;
    UI.push('quick', { score: G.score, best: target, day: !!day, hearts: G.hearts, of: G.max, shield: G.shield, perks: Object.keys(G.perks), times: times(), top: G.streak >= Q.step * (Q.most - 1), got: G.got, need: G.need, lift: G.lift, on: G.phase === 'open' || !!j || fall, label: j ? 'Push!' : fall ? 'Stop the lift' : 'Shut the doors', gauge, tip: G.hint ? G.hint.text : G.tip, dark: dim, off: G.phase === 'breach' || G.phase === 'end', left: dim || see ? +clamp(1 - e.t / e.max).toFixed(2) : 0, check: see && { free: e.max > 1e8, no: e.i + 1, of: e.list.length, rows: [e.signs.includes('pulse') && ['Pulse', see.bpm ? `${see.bpm} a minute` : 'None'], e.signs.includes('colour') && ['Got in with', `${see.item === 'flowers' ? '' : 'a '}${see.acc0} ${CAP.ITEM[see.item] || 'coat'}`]].filter(Boolean) }, pick: G.pick && G.pick.map(k => ({ id: k, name: Q.perks[k].name, text: Q.perks[k].text })), cursor: G.phase === 'choice' ? G.cursor : -1 });
    UI.push('tags', dim && !N.touch && G.yaw > .75 ? line().map((p, i) => { const q = CAP.R.project([p.x, (p.d.h || 1.7) + .16, p.z]); return q && { id: p.id, no: i + 1, x: +(q[0] / CAP.R.cw).toFixed(4), y: +(q[1] / CAP.R.ch).toFixed(4), s: G.cursor === i ? 'on' : '', key: '' }; }).filter(Boolean) : []);
  };
  G.quick = { tick, press, tap, move, out, fake, hint, sync, num: n => G.phase === 'choice' ? choosePerk(n - 1) : G.ev && G.ev.type === 'fake' ? (n <= G.ev.list.length && look(n - 1)) : choose(line()[n - 1]) }; nextLift(); go(); G.rt = .79; Game.adopt(G); shown(); A.power(true); UI.reset(G); return G;
};
