// Every sound is made live, from tones and noise. This file holds the recipes; Sound.swift plays them.
CAP.makeAudio = () => {
  const now = () => N.clock(), SH = { sine: 0, triangle: 1, sawtooth: 2, square: 3 }, FT = { lowpass: 0, bandpass: 1, highpass: 2 }; let vol = 1;
  const A = { enabled: true, sour: 0, tension: 0, music: 1, tune: 1, ready: () => true, unlock() { } };
  A.set = (v, k) => { A.enabled = v; if (k != null) vol = k; N.volume(v ? .85 * vol : 0); };
  const tone = (f, { t = 0, type = 'sine', a = .005, d = .3, v = .2, to = null, pan = 0, lp = 0 } = {}) => { N.tone([SH[type], f, t, a, d, v, to || f, pan, lp]); };
  const noise = ({ t = 0, f = 800, q = 1, type = 'bandpass', a = .005, d = .2, v = .3, to = null, pan = 0 } = {}) => { N.noise([FT[type], f, t, a, d, v, to || f, pan, q]); };
  const crack = n => { for (let i = 0; i < n; i++) noise({ t: i * .055 + Math.random() * .04, f: 900 + Math.random() * 2600, q: 3, a: .002, d: .035, v: .8 }); };
  Object.assign(A, {
    click() { noise({ f: 2400, d: .03, v: .3 }); tone(190, { d: .05, v: .16, type: 'square', lp: 900 }); },
    ding() { tone(1318, { d: 1.4, v: .13 }); tone(1046, { t: .26, d: 1.7, v: .13 }); tone(2637, { d: .5, v: .02 }); },
    sourDing() { tone(1290, { d: 1.2, v: .13, to: 1180 }); tone(870, { t: .3, d: 2, v: .14, to: 700 }); },
    door() { noise({ f: 420, q: .7, a: .1, d: .75, v: .24, to: 190 }); noise({ t: .78, f: 120, type: 'lowpass', d: .16, v: .9 }); tone(66, { t: .78, d: .18, v: .3 }); },
    slam() { noise({ f: 160, type: 'lowpass', d: .3, v: 1.4 }); tone(52, { d: .5, v: .55 }); noise({ f: 2600, d: .1, v: .2 }); },
    step(v = .3, pan = 0, kind = 0) { if (kind === 1) { noise({ f: 700, q: .8, a: .02, d: .22, v: v * .8, to: 260, pan }); return; } noise({ f: kind === 2 ? 1700 : 230 + Math.random() * 90, type: kind === 2 ? 'bandpass' : 'lowpass', d: kind === 2 ? .03 : .08, v: v * 1.4, pan }); if (!kind) noise({ f: 1500, d: .02, v: v * .2, pan }); },
    count(up) { if (up) { tone(620, { d: .12, v: .1, type: 'triangle' }); tone(830, { t: .08, d: .2, v: .1, type: 'triangle' }); } else { tone(300, { d: .3, v: .16, type: 'square', lp: 700, to: 150 }); tone(150, { t: .2, d: .7, v: .2, to: 70 }); } },
    heart(v) { tone(54, { d: .13, v: .5 * v, to: 38 }); tone(48, { t: .17, d: .17, v: .36 * v, to: 34 }); },
    thud(v = 1) { noise({ f: 95, type: 'lowpass', d: .26, v: 1.5 * v }); tone(44, { d: .3, v: .5 * v }); },
    creak() { tone(170 + Math.random() * 60, { type: 'sawtooth', a: .15, d: .8, v: .05, to: 95, lp: 900 }); noise({ f: 900, q: 9, a: .2, d: .7, v: .16, to: 420 }); },
    bang(v = .6) { for (let i = 0; i < 4; i++) noise({ t: i * .19, f: 230, type: 'lowpass', d: .1, v }); },
    growl(v = .3) { tone(74, { type: 'sawtooth', a: .15, d: 1.1, v, to: 56, lp: 380 }); tone(79, { type: 'square', a: .15, d: 1.0, v: v * .6, to: 60, lp: 300 }); },
    dog() { tone(92, { type: 'sawtooth', a: .1, d: .8, v: .2, to: 84, lp: 520 }); noise({ f: 340, q: 2, a: .1, d: .7, v: .16 }); },
    scream(v = 1) { const r = .85 + Math.random() * .35; for (let i = 0; i < 5; i++) { const f = (310 + i * 187) * r; tone(f, { type: 'sawtooth', a: .03 + i * .01, d: 1.1, v: .075 * v, to: f * (i % 2 ? 1.5 : .6), lp: 5200, pan: i / 2.5 - .8 }); } for (let i = 0; i < 9; i++) noise({ t: i * .07, f: 1100 + Math.random() * 1900, q: 4, a: .01, d: .07, v: .5 * v, pan: Math.random() * 1.4 - .7 }); for (const [f, k] of [[720, 1], [764, .8], [1130, .5], [415, .7]]) tone(f, { type: 'sawtooth', a: .02, d: 1.0, v: .16 * v * k, to: f * .52, lp: 3600 }); noise({ f: 2300, q: .6, a: .01, d: .95, v: .85 * v, to: 700 }); tone(40, { d: .9, v: .6 * v, a: .01 }); },
    crunch() { for (let i = 0; i < 6; i++) noise({ t: i * .09 + Math.random() * .05, f: 500 + Math.random() * 1400, q: 1.5, d: .05, v: .4 }); tone(68, { d: .5, v: .3, to: 40 }); },
    whisper(n = 5) { for (let i = 0; i < n; i++) noise({ t: i * .17 + Math.random() * .06, f: 2400 + Math.random() * 2200, q: 3.5, a: .04, d: .13, v: .16, pan: Math.random() * 1.6 - .8 }); },
    voice(p = 1, n = 5, v = .07) { for (let i = 0; i < n; i++) { const f = 125 * p * (1 + Math.random() * .3); tone(f, { t: i * .12, type: 'sawtooth', a: .02, d: .09, v, lp: 760 + Math.random() * 500, to: f * (.85 + Math.random() * .3) }); } },
    alarm() { for (let i = 0; i < 3; i++) { tone(540, { t: i * .34, type: 'square', d: .18, v: .08, lp: 1700 }); tone(430, { t: i * .34 + .17, type: 'square', d: .15, v: .08, lp: 1700 }); } },
    snap() { noise({ f: 3800, d: .28, v: 1.1, to: 500 }); tone(1500, { d: .5, v: .22, to: 90, type: 'sawtooth' }); },
    brake(ok) { noise({ f: ok ? 1900 : 700, q: 5, a: .02, d: ok ? 1.0 : .35, v: .7, to: ok ? 380 : 200 }); if (ok) A.slam(); },
    power(up) { tone(up ? 60 : 210, { type: 'sawtooth', a: .03, d: .9, v: .2, to: up ? 210 : 34, lp: 700 }); if (up) noise({ t: .1, f: 3000, q: 4, d: .1, v: .18 }); },
    drip() { tone(1250, { d: .08, v: .05, to: 2100 }); }, buzz() { tone(120, { type: 'square', d: .12, v: .035, lp: 1500 }); },
    hit() { tone(150, { d: .5, v: .5, to: 26 }); noise({ f: 5200, type: 'highpass', a: .16, d: .03, v: .5 }); },
    sting() { for (const [f, k] of [[1244, 1], [1318, 1], [1397, .8], [2217, .5]]) tone(f, { type: 'sawtooth', a: .01, d: 1.5, v: .07 * k, lp: 4200, to: f * .985 }); tone(46, { d: 1.2, v: .5 }); },
    turn() { crack(7); tone(98, { type: 'sawtooth', a: .25, d: .6, v: .3, to: 310, lp: 1400 }); tone(103, { type: 'square', a: .25, d: .6, v: .18, to: 340, lp: 900 }); noise({ f: 900, q: 1.2, a: .3, d: .4, v: .6, to: 3200 }); },
    phone(s) { for (let i = 0; i < 2; i++) for (let j = 0; j < 9; j++) { const t = i * .52 + j * .042; tone((j % 2 ? 1180 : 940) * (s ? .93 - j * .006 : 1), { t, d: .06, v: .075, type: 'triangle' }); if (s) tone((j % 2 ? 1180 : 940) * 1.03, { t, d: .06, v: .04, type: 'sawtooth', lp: 2200 }); } },
    bell() { tone(2093, { d: 1.6, v: .14 }); tone(4210, { d: .7, v: .05 }); tone(2093, { t: .22, d: 1.6, v: .12 }); }, chime() { [659, 523].forEach((f, i) => tone(f, { t: i * .3, d: 1.1, v: .1, type: 'triangle' })); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, { t: i * .24, d: 2.2, v: .08, type: 'triangle' })); },
  });
  // --- the tune: four slow chords on a tired electric piano ---
  const CH = [[50, 57, 60, 64, 65], [43, 53, 59, 62, 69], [48, 55, 59, 64, 67], [45, 52, 56, 61, 67]], MEL = [[69, -1, 72, -1, 71, 69, -1, 65], [64, -1, -1, 65, 67, -1, 62, -1], [64, -1, 67, 71, -1, 69, 67, -1], [61, -1, 64, -1, 67, 65, 64, 61]]; let nextT = 0, st = 0;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const ep = (m, t, d, v) => { const s = A.sour; N.piano([hz(m) * (1 + s * (Math.random() - .5) * .034) * (1 - s * .012), t - now(), d, v, s]); };
  let beat = 0, buzzT = 3;
  A.update = (dt, s) => { // s: {moving, speed, tension 0..1, music 0..1, sour, water}
    const t = now(); A.sour = s.sour || 0;
    N.mood(s.moving ? .5 : .1, 38 + (s.speed || 0) * 10, .05 + s.tension * .55, s.tension * 90, .2 * (s.music ?? 1) * A.tune);
    beat -= dt; if (beat <= 0 && s.tension > .25) { A.heart(.35 + s.tension * .8); beat = 1.15 - s.tension * .62; }
    buzzT -= dt; if (buzzT < 0) { s.water ? A.drip() : A.buzz(); buzzT = 1.4 + Math.random() * 5; }
    if (nextT < t) nextT = t + .05; while (nextT < t + .25) { const bar = Math.floor(st / 8) % 4, k = st % 8, e = .31 * (1 + A.sour * .1); if (k === 0) CH[bar].forEach((m, i) => ep(m, nextT + i * .016, 2.3, .15)); if (k === 3 || k === 6) CH[bar].slice(2).forEach(m => ep(m, nextT, .55, .075)); if (k === 0 || k === 5) ep(CH[bar][0] - 12, nextT, .8, .28); const m = MEL[bar][k]; if (m > 0 && Math.floor(st / 32) % 2) ep(m + 12, nextT, .9, .11); nextT += e * (k % 2 ? .86 : 1.14); st++; }
  };
  nextT = now() + .2; return CAP.A = A;
};
