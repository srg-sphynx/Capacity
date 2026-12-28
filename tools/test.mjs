// node tools/test.mjs [seed ...]   plays every mode with a perfect player and checks that the game is fair. ONLY=mac or ONLY=web runs one half.
// Runs the real game scripts with nothing plugged in: no window, no graphics, no sound, no packages.
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const seeds = process.argv.slice(2).map(Number).filter(Number.isFinite); if (!seeds.length) seeds.push(11, 22, 37);

// the "machine" the game talks to: hands out numbers for pictures and shapes, and draws nothing
let id = 1; const next = () => ++id, answers = { now: () => performance.now(), log: t => console.log(t), size: () => [1280, 800, 1], best: () => 'low', gpu: () => 0, faults: () => 0, clock: () => performance.now() / 1000, load: () => '', bake: () => [next(), next()], canvas: next, picture: next, solid: next, mesh: next, sculpt: next };
const N = new Proxy(answers, { get: (o, k) => k in o ? o[k] : () => 0 });
const bodies = {}; vm.runInNewContext(read('js/bodies.js').replace(/data:\s*(["'`])[A-Za-z0-9+/=\s]*\1/, 'data: ""'), { CAP: bodies }); // the list of shapes, without the shapes
const maths = read('js/engine.js').split(/\n[^\n]*---- shaders ----/)[0] + '\n}';
// the rules as the Mac app has them, and as the browser has them. The browser also gets the quick ride
const FILES = { mac: ['js/data.js', 'js/game.js'], web: ['js/data.js', 'web/rules.js', 'js/game.js', 'js/quick.js'] };
const source = kind => [read('mac/scripts/before.js'), maths, `CAP.BODIES = ${JSON.stringify({ index: bodies.BODIES.index })};`, ...['mac/scripts/draw.js', 'js/art.js', 'js/actors.js', 'js/world.js', 'mac/scripts/sound.js', ...FILES[kind], 'mac/scripts/shell.js'].map(read), 'for (const [, step] of CAP.start) step();', ...['mac/tests/rules.js', 'js/test.js'].map(read), `CAP.R.quality('low');`, kind === 'web' ? read('tools/quick.js') : 'const quickTests = () => [];',
  `CAP.runTests(${JSON.stringify(seeds)}).then(r => { const q = quickTests(${JSON.stringify(seeds)}); r.bad.push(...q.filter(t => !t.ok)); r.pass += q.filter(t => t.ok).length; r.fail = r.bad.length; r.notes = q.filter(t => t.info); return r; }).then(DONE, FAIL);`].join('\n;\n');

let failed = 0; for (const kind of ['mac', 'web'].filter(k => !process.env.ONLY || k === process.env.ONLY)) {
  const from = performance.now(), result = await new Promise((DONE, FAIL) => vm.runInNewContext(source(kind), { N, ORDERS: new Float32Array(4e6), DONE, FAIL }, { filename: `capacity-${kind}.js` }));
  for (const b of result.bad) console.error(`✗ ${b.group}: ${b.name} (${b.info})`); if (process.env.NOTES) for (const n of result.notes) console.log(`  ${n.name}: ${n.info}`);
  console.log(`${result.fail ? '✗' : '✓'} ${kind === 'mac' ? 'Mac rules' : 'Browser rules and quick ride'}: ${result.pass} checks passed, ${result.fail} failed (seeds ${seeds.join(', ')}, ${((performance.now() - from) / 1000).toFixed(1)} s)`); failed += result.fail || !result.pass ? 1 : 0;
}
process.exit(failed ? 1 : 0);
