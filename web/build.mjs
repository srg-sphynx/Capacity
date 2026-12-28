// node web/build.mjs   puts the browser version together in dist/. No packages needed.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import vm from 'node:vm'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'dist'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), hash = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 10);
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); const put = (name, data) => { fs.writeFileSync(path.join(out, name), data); return name; }, stamp = (name, data) => put(name.replace('.', '.' + hash(data) + '.'), data);

// the sculpted bodies become two files: light ones to open with, detailed ones to follow
const box = { CAP: {} }; vm.runInNewContext(read('js/bodies.js'), box); const { index, data } = box.CAP.BODIES, raw = zlib.gunzipSync(Buffer.from(data, 'base64')), part = [[], []];
for (const h of Object.values(index)) { let o = h.o; delete h.o; h.l.forEach((l, i) => { const n = 14 * l.n + 3 * l.i; part[i].push(raw.subarray(o, o + n)); o += n; }); }
const bodies = part.map((p, i) => stamp(['bodies-fine.bin', 'bodies-light.bin'][i], zlib.gzipSync(Buffer.concat(p), { level: 9 }))), files = { bodies, worker: stamp('worker.js', read('web/worker.js')) };

const shared = ['js/art.js', 'js/actors.js', 'js/world.js', 'mac/scripts/sound.js', 'js/data.js', 'web/rules.js', 'js/game.js', 'js/quick.js', 'mac/scripts/shell.js'], js = [
  read('js/engine.js'), `CAP.FILES = ${JSON.stringify(files)}; CAP.BODIES = { index: ${JSON.stringify(index)} };`, read('web/audio.js'), read('web/host.js'), 'const N = makeHost();', read('web/ui.js'), ...shared.map(read), read('web/main.js')].join('\n;\n');
const app = stamp('capacity.js', js), css = stamp('style.css', read('web/style.css'));
const page = extra => read('web/index.html').replace('<!-- styles -->', `<link rel="stylesheet" href="${css}">`).replace('<!-- scripts -->', `<script src="${app}"></script>${extra}`);
put('index.html', page('')); put('.nojekyll', ''); put('manifest.webmanifest', read('web/manifest.webmanifest')); for (const f of ['icon.png', 'social.jpg']) if (fs.existsSync(path.join(root, 'web', f))) fs.copyFileSync(path.join(root, 'web', f), path.join(out, f)); else console.warn('missing web/' + f);
put('test.js', read('js/test.js'));
for (const f of fs.readdirSync(out).sort()) console.log(String(Math.round(fs.statSync(path.join(out, f)).size / 1024)).padStart(6) + ' KB  ' + f);
