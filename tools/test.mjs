// node tools/test.mjs [seed ...]   plays every mode with a perfect player and checks that the game is fair.
// Runs the real game scripts with nothing plugged in: no window, no graphics, no sound, no packages.
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const seeds = process.argv.slice(2).map(Number).filter(Number.isFinite); if (!seeds.length) seeds.push(11, 22, 37);

// the "machine" the game talks to: hands out numbers for pictures and shapes, and draws nothing
let id = 1; const next = () => ++id, answers = { now: () => performance.now(), log: t => console.log(t), size: () => [1280, 800, 1], best: () => 'low', gpu: () => 0, faults: () => 0, clock: () => performance.now() / 1000, load: () => '', bake: () => [next(), next()], canvas: next, picture: next, solid: next, mesh: next, sculpt: next };
const N = new Proxy(answers, { get: (o, k) => o[k] || (() => 0) });
const bodies = {}; vm.runInNewContext(read('js/bodies.js').replace(/data:\s*(["'`])[A-Za-z0-9+/=\s]*\1/, 'data: ""'), { CAP: bodies }); // the list of shapes, without the shapes
const maths = read('js/engine.js').split(/\n[^\n]*---- shaders ----/)[0] + '\n}';
const source = [read('mac/scripts/before.js'), maths, `CAP.BODIES = ${JSON.stringify({ index: bodies.BODIES.index })};`, ...['mac/scripts/draw.js', 'js/art.js', 'js/actors.js', 'js/world.js', 'mac/scripts/sound.js', 'js/data.js', 'js/game.js', 'mac/scripts/shell.js'].map(read), 'for (const [, step] of CAP.start) step();', ...['mac/tests/rules.js', 'js/test.js'].map(read),
  `CAP.R.quality('low'); CAP.runTests(${JSON.stringify(seeds)}).then(DONE, FAIL);`].join('\n;\n');

const from = performance.now(), result = await new Promise((DONE, FAIL) => vm.runInNewContext(source, { N, ORDERS: new Float32Array(4e6), DONE, FAIL }, { filename: 'capacity.js' }));
for (const b of result.bad) console.error(`✗ ${b.group}: ${b.name} (${b.info})`);
console.log(`${result.fail ? '✗' : '✓'} ${result.pass} checks passed, ${result.fail} failed (seeds ${seeds.join(', ')}, ${((performance.now() - from) / 1000).toFixed(1)} s)`);
process.exit(result.fail || !result.pass ? 1 : 0);
