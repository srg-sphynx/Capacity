// Starts everything, then runs the clock: loading, frames, and what the player does with keys, mouse, fingers and controllers.
{
  const $ = s => document.querySelector(s), canvas = $('#gl'), Q = new URLSearchParams(location.search), rest = () => new Promise(f => { const c = new MessageChannel(); c.port1.onmessage = f; c.port2.postMessage(0); }), frame = () => new Promise(f => document.hidden ? setTimeout(f, 16) : requestAnimationFrame(f));
  const bar = $('#bar'); let shown = 0; const tell = p => { shown = Math.max(shown, p); bar.style.transform = `scaleX(${shown})`; };
  const send = WEB.send;

  // ---- the sculpted bodies: rough ones first so the game can open, fine ones while the player reads the title ----
  const bodies = lod => new Promise((ok, no) => {
    const X = CAP.BODIES.index, w = new Worker(CAP.FILES.worker), list = Object.entries(X).map(([k, h]) => ({ k, n: h.l[lod].n, i: h.l[lod].i })), Q = []; let going = false, ended = false;
    const drain = async () => { if (going) return; going = true; while (Q.length) { const { k, b, I } = Q.shift(), m = CAP.R.sculpted(X[k].l[lod], b, I); const M = CAP.Mesh[k]; if (lod) CAP.Mesh[k] = { l: [m, m], J: X[k].J }; else M.l[0] = m; await (lod ? rest() : frame()); } going = false; if (ended) { w.terminate(); ok(); } };
    w.onerror = e => { w.terminate(); no(Error(e.message || 'The worker could not start.')); };
    w.onmessage = ({ data: d }) => { if (d.error) { w.terminate(); no(Error(d.error)); } else if (d.done) { ended = true; drain(); } else if (d.k) { Q.push(d); drain(); } else if (lod && CAP.onLoad) CAP.onLoad(d.p); };
    w.postMessage({ url: new URL(CAP.FILES.bodies[lod], location.href).href, list, lod });
  });

  const start = async () => {
    const t0 = performance.now(), mark = {}, lap = k => { mark[k] = Math.round(performance.now() - t0); };
    let R; try { R = CAP.initGL(canvas); } catch (e) { return WEB.trouble(e.message); }
    if (!R) return WEB.trouble('This browser cannot draw it. Capacity needs WebGL 2, so try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration turned on.');
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stop = true; WEB.trouble('The graphics card took a break. Your progress is saved.'); });
    CAP.Mesh = {}; CAP.onLoad = p => tell(.05 + p * .55); const rough = bodies(1); rough.catch(() => { }); CAP.makeArt(true);
    await R.ready(p => tell(.1 * p)); lap('shaders'); CAP.makeArt(); lap('art');
    const paints = CAP.paints; for (let i = 0; i < paints.length; i++) { CAP.T[paints[i]]; tell(.1 + .5 * i / paints.length); if (i % 2) await frame(); } lap('surfaces');
    await rough; lap('bodies'); tell(.7); CAP.makeActors(); await frame(); CAP.makeWorld(); tell(.85); await frame(); CAP.makeAudio(); CAP.makeGame(); CAP.UI.boot(); lap('game');
    document.body.dataset.screen = 'load'; CAP.tick(1 / 60, 1 / 60); await frame(); CAP.tick(1 / 60, 1 / 60); tell(1); lap('ready'); CAP.timing = mark;
    const slow = navigator.connection && navigator.connection.saveData; CAP.fine = slow ? Promise.resolve() : (CAP.R.busy = 1, bodies(0)).then(() => { CAP.R.busy = 0; lap('fine'); }, e => { CAP.R.busy = 0; console.warn('Fine models did not load: ' + e.message); });
    CAP.R.giveWay = () => { if (eased || hz < 75 || (N.set.fps || 60) <= 60) return false; return eased = true; }; // 60 sharp frames beat 120 soft ones
    document.body.classList.add('ready'); requestAnimationFrame(loop); if (Q.has('go') || Q.has('test')) return enter(); $('#enter').focus({ preventScroll: true });
  };
  let inside = false; const enter = () => { if (inside) return; inside = true; N.synth.unlock(); $('#load').classList.add('gone'); setTimeout(() => { $('#load').hidden = true; }, 900); document.body.dataset.screen = CAP.UI.get(); WEB.controls(); };
  $('#enter').onclick = () => { enter(); send('quick'); }; $('#menu').onclick = enter;

  // ---- frames ----
  let last = 0, stop = false, hz = 60, fast = [], target = 0, owed = 0, eased = false; const next = [];
  const warm = () => { const g = CAP.Game.G, W = CAP.World.themes, k = g ? (g.plan[g.idx + 1] || {}).theme : { hotel: 'ward', ward: 'service', service: 'office', office: 'hotel', archive: 'school', school: 'flood', flood: 'hotel' }[CAP.Game.attract.theme]; if (!k || !W[k] || (!g && next[0] === k)) return; next[0] = k; CAP.warm(W[k].wall); CAP.warm(W[k].floor); };
  const loop = now => {
    if (stop) return; requestAnimationFrame(loop); const gap = (now - last) / 1000; if (last && gap < .05) { fast.push(gap); if (fast.length > 90) { fast.sort((a, b) => a - b); const r = 1 / fast[30]; hz = [240, 165, 144, 120, 90, 75, 60].find(n => n === hz || r > n * .93) || 60; fast = []; } }
    const s = CAP.UI.get(), want = Math.min(hz, (N.set.fps || 60) > 60 && !eased ? 240 : 60), slow = s === 'pause' || s === 'guide' || s === 'brief' || s === 'end' || s === 'over' || !inside, cap = slow ? 30 : want;
    if (last && cap < hz * .8) { owed += gap; if (owed < 1 / cap - .002) { last = now; held += gap; return; } owed = Math.min(owed - 1 / cap, .02); }
    last = now; const dt = Math.min(.25, gap + held || 1 / 60); held = 0; N.poll(send); warm();
    try { CAP.tick(dt, slow ? 1 / 30 : 1 / want); } catch (e) { stop = true; console.error(e); N.flush(); WEB.trouble('Something broke on this floor. Your progress is saved.'); }
    if (s === 'play' && (idle += dt) > 2.5) document.body.classList.add('still');
  }; let held = 0, idle = 0;

  // ---- keys ----
  const NAMED = { ' ': 'space', Enter: 'return', Escape: 'escape', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Tab: 'tab', Backspace: 'delete' }, nameOf = e => NAMED[e.key] || (e.key.length === 1 ? e.key.toLowerCase() : null);
  const own = (e, k) => { const a = document.activeElement; if (!a || a === document.body) return false; if (a.matches('input,select')) return true; return (k === 'space' || k === 'return') && a.matches('button,a') && a.matches(':focus-visible'); };
  addEventListener('keydown', e => { if (!inside || e.metaKey || e.ctrlKey || e.altKey) return; const k = nameOf(e); if (!k) return; hands(false); if (WEB.catching()) { e.preventDefault(); e.stopPropagation(); return WEB.caught(k); } if ($('#settings').open || k === 'tab' || own(e, k)) return; if (k === 'f' && !e.repeat && !Object.values(WEB.state.settings.keys).includes('f')) { e.preventDefault(); return WEB.full(); } if (send('key', [k, true, e.repeat])) e.preventDefault(); }, true);
  addEventListener('keyup', e => { if (!inside) return; const k = nameOf(e); if (k && !$('#settings').open && !own(e, k)) send('key', [k, false, false]); });
  // ---- mouse and fingers ----
  const hands = t => { if (N.touch !== t) { N.touch = t; WEB.controls(); } }, stir = () => { idle = 0; document.body.classList.remove('still'); }; let from = null; const across = e => { const dx = Math.abs(e.clientX - from.x); return dx > 56 && dx > Math.abs(e.clientY - from.y) * 1.2; };
  addEventListener('pointerdown', e => { hands(e.pointerType === 'touch'); N.synth.unlock(); stir(); }, true);
  addEventListener('pointermove', e => { if (!inside) return; if (e.pointerType === 'touch') { if (!from || e.pointerId !== from.id) return; if (across(e)) { from = null; send('look', [0, 0]); return send('turn'); } send('look', [Math.max(-1, Math.min(1, (from.x - e.clientX) / innerWidth * 1.6)), Math.max(-1, Math.min(1, (e.clientY - from.y) / innerHeight * 1.6))]); return; } if (e.movementX || e.movementY) stir(); send('look', [(e.clientX / innerWidth - .5) * 2, (.5 - e.clientY / innerHeight) * 2]); });
  const stage = $('#stage'); stage.addEventListener('pointerdown', e => { if (e.button) return; const g = CAP.Game && CAP.Game.G; if (inside && g && g.quick && CAP.UI.get() === 'play') { e.preventDefault(); return send('tap', [e.clientX, e.clientY]); } from = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  addEventListener('pointerup', e => { if (!from || e.pointerId !== from.id) return; const f = from, dx = e.clientX - f.x; from = null; if (e.pointerType === 'touch') send('look', [0, 0]); if (!inside) return; if (Math.abs(dx) < 14) send('click', [f.x, f.y]); }); addEventListener('pointercancel', () => { if (from) send('look', [0, 0]); from = null; });
  addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b && e.detail) b.blur(); }); addEventListener('contextmenu', e => { if (!e.target.closest('a')) e.preventDefault(); });
  // ---- coming and going ----
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (inside) send('pause'); N.flush(); N.synth.sleep(true); } else { last = 0; N.synth.sleep(false); } }); addEventListener('blur', () => { if (inside && !Q.has('test')) { send('release'); send('pause'); } });
  let wasFull = false; document.addEventListener('fullscreenchange', () => { const f = !!document.fullscreenElement; if (wasFull && !f) { send('pause'); if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); } wasFull = f; });
  hands(matchMedia('(pointer: coarse)').matches); WEB.controls(); document.body.dataset.screen = 'load'; window.CAP = CAP; window.N = N;
  start().catch(e => { console.error(e); WEB.trouble(e.message && /fetch|load|\d{3}$/i.test(e.message) ? 'Part of the game did not arrive. Check your connection.' : 'It could not start: ' + e.message); });
}
