// The little that the shared game scripts expect to find around them. Nothing here is a web page: N is the native side of the app.
const performance = { now: () => N.now() };
const setTimeout = f => { Promise.resolve().then(f); return 0; };
const console = { log: (...a) => N.log(a.map(String).join(' ')), error: (...a) => N.log('ERROR ' + a.map(x => x && x.stack ? x.message + '\n' + x.stack : String(x)).join(' ')) }; console.warn = console.log;
const document = { hidden: false,
  // a drawing surface for signs and lettering, drawn by Core Graphics
  createElement() {
    const cv = { width: 0, height: 0, id: 0, getContext() { return cv.g || (cv.g = make(cv)); } };
    const make = c => { c.id = N.canvas(c.width, c.height); const P = { fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, globalAlpha: 1, font: '', textAlign: 'left' }, g = {}, send = (op, a = [], s = '') => N.ink(c.id, op, a, s);
      const css = s => { if (s[0] === '#') return [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255).concat(1); const q = s.match(/[\d.]+/g).map(Number); return [q[0] / 255, q[1] / 255, q[2] / 255, q[3] ?? 1]; };
      const paint = (op, v, a) => typeof v === 'string' ? send(op, [...a, ...css(v)]) : send(op + 'Grad', [...a, v.r, ...v.p, ...v.s.flat()]);
      for (const k in P) Object.defineProperty(g, k, { get: () => P[k], set: v => { P[k] = v; if (k === 'lineWidth') send('lw', [v]); if (k === 'globalAlpha') send('alpha', [v]); if (k === 'font') send('font', [], v); if (k === 'textAlign') send('align', [], v); } });
      const grad = (r, p) => ({ r, p, s: [], addColorStop(o, col) { this.s.push([o, ...css(col)]); } });
      Object.assign(g, { createLinearGradient: (a, b, d, e) => grad(0, [a, b, 0, d, e, 0]), createRadialGradient: (...a) => grad(1, a), fillRect: (x, y, w, h) => paint('rect', P.fillStyle, [x, y, w, h]), fill: () => paint('fill', P.fillStyle, []), stroke: () => paint('stroke', P.strokeStyle, []), strokeRect: (x, y, w, h) => { send('begin'); send('path', [4, x, y, w, h]); paint('stroke', P.strokeStyle, []); }, fillText: (s, x, y) => paint2(s, x, y) });
      const paint2 = (s, x, y) => send('text', [x, y, ...css(P.fillStyle)], String(s));
      g.beginPath = () => send('begin'); g.moveTo = (x, y) => send('path', [0, x, y]); g.lineTo = (x, y) => send('path', [1, x, y]); g.quadraticCurveTo = (a, b, x, y) => send('path', [2, a, b, x, y]); g.ellipse = (x, y, a, b, r) => send('path', [3, x, y, a, b, r]); g.arc = (x, y, r) => send('path', [3, x, y, r, r, 0]); g.roundRect = (x, y, w, h, r) => send('path', [5, x, y, w, h, r]);
      g.save = () => send('save'); g.restore = () => send('restore'); g.translate = (x, y) => send('move', [x, y]); g.rotate = a => send('turn', [a]); g.transform = (...a) => send('shear', a); return g; };
    return cv; } };
