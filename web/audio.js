// A small synthesiser on Web Audio. Nothing is recorded: every footstep, scream and chord is built from oscillators and noise as it plays.
// The recipes live in mac/scripts/sound.js and are shared with the Mac version.
const makeSynth = () => {
  const SHAPE = ['sine', 'triangle', 'sawtooth', 'square'], FILTER = ['lowpass', 'bandpass', 'highpass'], want = { vol: .85, duck: 1, mood: [0, 42, 0, 0, .2] };
  let c = null, sfx, music, hiss, P, live = 0; const at = t => c.currentTime + Math.max(0, t);
  const glide = (p, v, tc, k) => { if (P.last[k] !== undefined && Math.abs(P.last[k] - v) < Math.max(1e-4, Math.abs(v) * .008)) return; P.last[k] = v; p.setTargetAtTime(v, c.currentTime, tc); };
  const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, filter = (type, f, q, to) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const build = () => {
    c = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); const sr = c.sampleRate;
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -16; limit.ratio.value = 6; limit.attack.value = .003; limit.release.value = .25; limit.connect(c.destination);
    const duck = gain(want.duck, limit), vol = gain(want.vol, duck);
    // the sound of a small tiled room, laid over everything
    const len = Math.floor(sr * 2.2), ir = c.createBuffer(2, len, sr); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    const room = c.createConvolver(); room.buffer = ir; room.connect(gain(.32, vol)); sfx = gain(1, vol); sfx.connect(gain(.5, room));
    hiss = c.createBuffer(1, sr * 2, sr); { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const tuneOut = gain(1, vol); tuneOut.connect(room); const lp = filter('lowpass', 1500, 1, tuneOut), hp = filter('highpass', 230, 1, lp); music = gain(.2, hp);
    // the lift itself: a hum, a drone that sours, and moving air
    const car = gain(.5, vol), hum = gain(0, car), drone = gain(0, car), osc = (type, f, to) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; };
    const humO = osc('sawtooth', 42, filter('lowpass', 130, 1, hum)), dl = filter('lowpass', 340, 1, drone), Dr = [55, 58.27, 82.4, 110.6].map(f => osc('triangle', f, dl)); const air = c.createBufferSource(); air.buffer = hiss; air.loop = true; air.connect(filter('bandpass', 260, .5, gain(.05, car))); air.start();
    P = { vol: vol.gain, duck: duck.gain, hum: hum.gain, hz: humO.frequency, drone: drone.gain, bend: Dr[1].detune, music: music.gain, last: {} };
  };
  const ok = () => c && c.state === 'running' && live < 240, shape = (g, t, a, d, v) => { a = Math.max(a, .0005); g.setValueAtTime(.0001, t); g.linearRampToValueAtTime(v, t + a); g.exponentialRampToValueAtTime(.0001, t + a + d); };
  const run = (src, t, len, ...rest) => { live++; src.onended = () => { live--; for (const n of [src, ...rest]) n.disconnect(); }; src.start(t); src.stop(t + len); };
  const place = (g, pan) => { if (!pan || !c.createStereoPanner) { g.connect(sfx); return []; } const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(sfx); return [p]; };
  return {
    get clock() { return c ? c.currentTime : 0; }, get state() { return c ? c.state : 'off'; },
    unlock() { try { if (!c) build(); if (c.state !== 'running') c.resume(); } catch (e) { console.warn('No sound: ' + e.message); } },
    sleep(on) { if (c) on ? c.suspend() : c.resume(); },
    tone([w, f, t, a, d, v, to, pan, lp]) { if (!ok()) return; const o = c.createOscillator(), g = c.createGain(), s = at(t), extra = []; o.type = SHAPE[w]; o.frequency.setValueAtTime(Math.max(1, f), s); if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(1, to), s + a + d); shape(g.gain, s, a, d, Math.max(.0002, v)); if (lp) extra.push(o.connect(filter('lowpass', lp, 1, g))); else o.connect(g); extra.push(g, ...place(g, pan)); run(o, s, a + d + .05, ...extra); },
    noise([ty, f, t, a, d, v, to, pan, q]) { if (!ok()) return; const n = c.createBufferSource(), g = c.createGain(), s = at(t), b = filter(FILTER[ty], Math.max(1, f), q, g); n.buffer = hiss; n.loop = true; if (to !== f) { b.frequency.setValueAtTime(Math.max(1, f), s); b.frequency.exponentialRampToValueAtTime(Math.max(1, to), s + a + d); } shape(g.gain, s, a, d, Math.max(.0002, v)); n.connect(b); const len = a + d + .05; live++; const rest = place(g, pan); n.onended = () => { live--; for (const x of [n, b, g, ...rest]) x.disconnect(); }; n.start(s, Math.random()); n.stop(s + len); },
    // a tired electric piano: one sine bending another
    piano([hz, t, d, v, sour]) { if (!ok()) return; const s = at(t), o = c.createOscillator(), m = c.createOscillator(), md = c.createGain(), w = c.createOscillator(), wg = c.createGain(), g = c.createGain(), len = d + .1; o.frequency.value = hz; m.frequency.value = hz * 2.001; md.gain.setValueAtTime(hz * .9, s); md.gain.exponentialRampToValueAtTime(hz * .05, s + .6); w.frequency.value = .8 + sour * 3; wg.gain.value = 1.5 + sour * 9; m.connect(md); md.connect(o.frequency); w.connect(wg); wg.connect(o.detune); shape(g.gain, s, .012, d, v); o.connect(g); g.connect(music); m.start(s); w.start(s); m.stop(s + len); w.stop(s + len); run(o, s, len, m, md, w, wg, g); },
    volume(v) { want.vol = v; if (c) glide(P.vol, v, .05, 'vol'); }, duck(on) { want.duck = on ? .25 : 1; if (c) glide(P.duck, want.duck, .12, 'duck'); },
    mood(...m) { if (!c) return; ['hum', 'hz', 'drone', 'bend', 'music'].forEach((k, i) => glide(P[k], m[i], [.25, .2, .5, .4, .3][i], k)); },
  };
};
