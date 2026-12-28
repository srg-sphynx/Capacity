import { heads, hairs } from './heads.mjs'; import { shot, sheet } from './preview.mjs';
const [, , out, cols, ...names] = process.argv; sheet(names.map(n => { const [a, b, y] = n.split(':'); const p = [heads[a]()]; if (b) p.push(hairs[b]()); return shot(p, { yaw: y ? +y : .45, eyes: !['blank', 'porter', 'dummy', 'hollow', 'mask', 'portrait'].includes(a), w: 270, h: 340 }); }), +cols, out);
