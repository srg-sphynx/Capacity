// The browser's side of the game. mac/scripts/shell.js talks to an object called N; on the Mac that is Swift, here it is this file.
const makeHost = () => {
  const KEY = 'capacity.save', synth = makeSynth(); let dirty = null, set = {}; const look = {};
  const store = { get: () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } }, put: t => { try { localStorage.setItem(KEY, t); } catch (e) { } } };
  const N = {
    synth, now: () => performance.now(), log: t => console.log(t), clock: () => synth.clock,
    tone: synth.tone, noise: synth.noise, piano: synth.piano, volume: synth.volume, duck: synth.duck, mood: synth.mood,
    // a first visit starts at the display's own frame rate
    load: () => store.get() || JSON.stringify({ set: { fps: 120 } }), save: t => { dirty = t; }, flush() { if (dirty != null) { store.put(dirty); dirty = null; } },
    ui: (k, t) => WEB.take(k, JSON.parse(t)), toast: (a, b) => WEB.toast(a, b), playing: on => { N.live = on; WEB.awake(on); }, live: false,
    apply(t) { set = JSON.parse(t); N.set = set; if (CAP.R.canHDR()) CAP.R.enableHDR(set.hdr); },
    copy(t) { const old = () => { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); try { document.execCommand('copy'); } catch (e) { } a.remove(); }; navigator.clipboard ? navigator.clipboard.writeText(t).catch(old) : old(); },
    rumble(power, time) { if (!set.rumble) return; const p = N.pad && navigator.getGamepads()[N.pad.i]; if (p && p.vibrationActuator) p.vibrationActuator.playEffect('dual-rumble', { duration: time * 1000, strongMagnitude: power, weakMagnitude: power * .6 }).catch(() => { }); else if (N.touch && navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(Math.round(time * 1000 * Math.min(1, power + .2) * .5)); },
    pad: null, touch: false, set,
  };
  // controllers are read once a frame
  const NAMES = { 0: 'a', 1: 'b', 2: 'x', 3: 'y', 4: 'lb', 5: 'rb', 7: 'a', 9: 'menu', 12: 'up', 13: 'down', 14: 'left', 15: 'right' }, held = {};
  N.poll = send => { if (!navigator.getGamepads) return; let p = null; for (const q of navigator.getGamepads()) if (q && q.connected && q.buttons.length > 9) { p = q; break; } const id = p ? p.id.replace(/\s*\(.*$/, '').slice(0, 28) || 'Controller' : null; if ((N.pad && N.pad.id) !== id) { N.pad = p ? { id, i: p.index } : null; WEB.controls(); } if (!p) return; N.pad.i = p.index;
    const now = {}; p.buttons.forEach((b, i) => { if (NAMES[i]) now[NAMES[i]] = now[NAMES[i]] || b.pressed; }); const [x = 0, y = 0, rx = 0, ry = 0] = p.axes; for (const [k, v] of [['left', -x], ['right', x], ['up', -y], ['down', y]]) if (v > .6 || (held[k] && v > .35)) now[k] = true;
    for (const k in { ...now, ...held }) if (!!now[k] !== !!held[k]) { held[k] = !!now[k]; synth.unlock(); send('pad', [k, held[k]]); } if (Math.hypot(rx, ry) > .12 || look.on) { look.on = Math.hypot(rx, ry) > .12; send('look', [rx * 1.4, -ry * 1.4]); } };
  addEventListener('pagehide', () => N.flush()); setInterval(() => N.flush(), 1000); return N;
};
