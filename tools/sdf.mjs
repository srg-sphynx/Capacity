// Signed-distance sculpting: blend solid forms together, then skin the result with a mesh (surface nets).
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const noise = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let u = x - X, v = y - Y, w = z - Z; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); const l = (a, b, t) => a + (b - a) * t, H = (i, j, k) => hash(X + i, Y + j, Z + k); return l(l(l(H(0, 0, 0), H(1, 0, 0), u), l(H(0, 1, 0), H(1, 1, 0), u), v), l(l(H(0, 0, 1), H(1, 0, 1), u), l(H(0, 1, 1), H(1, 1, 1), u), v), w) * 2 - 1; };
export const fbm = (x, y, z, o = 3) => { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.3; a *= .5; } return s; };
export const ridge = (x, y, z, o = 3) => { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * (1 - Math.abs(noise(x, y, z)) * 2); x = x * 2.1 + 5.2; y = y * 2.1 + 1.9; z = z * 2.1 + 8.8; a *= .5; } return s; };
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const add3 = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len3 = a => Math.hypot(a[0], a[1], a[2]), lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const rotm = (rx = 0, ry = 0, rz = 0) => { const [a, b, c, d, e, f] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)]; return [c * e, -c * f, d, a * f + b * d * e, a * e - b * d * f, -b * c, b * f - a * d * e, b * e + a * d * f, a * c]; }; // rows

// primitives: { f(x,y,z), c, r } with a bounding sphere for culling
export const ell = (c, r, rot) => {
  const [a, b, d] = r, [cx, cy, cz] = c, m = rot && rotm(...rot); return {
    c, r: Math.max(a, b, d), f(x, y, z) {
      x -= cx; y -= cy; z -= cz; if (m) { const X = m[0] * x + m[3] * y + m[6] * z, Y = m[1] * x + m[4] * y + m[7] * z; z = m[2] * x + m[5] * y + m[8] * z; x = X; y = Y; }
      const k0 = Math.hypot(x / a, y / b, z / d), k1 = Math.hypot(x / (a * a), y / (b * b), z / (d * d)); return k1 < 1e-6 ? -Math.min(a, b, d) : k0 * (k0 - 1) / k1;
    }
  };
};
export const sph = (c, r) => ({ c, r, f: (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r });
export const cone = (a, b, r0, r1 = r0) => { // capsule with two radii
  const d = sub3(b, a), L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1e-9; return {
    c: lerp3(a, b, .5), r: Math.sqrt(L2) / 2 + Math.max(r0, r1), f(x, y, z) { x -= a[0]; y -= a[1]; z -= a[2]; const t = clamp((x * d[0] + y * d[1] + z * d[2]) / L2); return Math.hypot(x - d[0] * t, y - d[1] * t, z - d[2] * t) - r0 - (r1 - r0) * t; }
  };
};
export const path = (pts, r0, r1 = r0) => { const n = pts.length - 1, seg = pts.slice(1).map((p, i) => cone(pts[i], p, mix(r0, r1, i / n), mix(r0, r1, (i + 1) / n))); let c = [0, 0, 0]; pts.forEach(p => c = add3(c, p, 1 / pts.length)); return { c, r: Math.max(...pts.map(p => len3(sub3(p, c)))) + Math.max(r0, r1), f(x, y, z) { let d = 1e9; for (const s of seg) { const e = s.f(x, y, z); if (e < d) d = e; } return d; } }; };
export const box = (c, h, rd = .005, rot) => { const m = rot && rotm(...rot); return { c, r: len3(h) + rd, f(x, y, z) { x -= c[0]; y -= c[1]; z -= c[2]; if (m) { const X = m[0] * x + m[3] * y + m[6] * z, Y = m[1] * x + m[4] * y + m[7] * z; z = m[2] * x + m[5] * y + m[8] * z; x = X; y = Y; } const a = Math.abs(x) - h[0] + rd, b = Math.abs(y) - h[1] + rd, d = Math.abs(z) - h[2] + rd; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - rd; } }; };
// elliptical tube of cloth between two heights; rows of [y, rx, rz, cz]; wave(theta, y) pushes folds in and out
export const drape = (rows, wave) => { rows = rows.slice().sort((a, b) => a[0] - b[0]); const y0 = rows[0][0], y1 = rows[rows.length - 1][0]; return { c: [0, (y0 + y1) / 2, 0], r: Math.hypot((y1 - y0) / 2, Math.max(...rows.map(r => Math.max(r[1], r[2] + Math.abs(r[3] || 0)))) * 1.15) + .03, f(x, y, z) { const q = clamp(y, y0, y1); let i = 0; while (i < rows.length - 2 && q > rows[i + 1][0]) i++; const a = rows[i], b = rows[i + 1], t = sstep(0, 1, (q - a[0]) / (b[0] - a[0])) * .5 + .5 * (q - a[0]) / (b[0] - a[0]), rx = mix(a[1], b[1], t), rz = mix(a[2], b[2], t); z -= mix(a[3] || 0, b[3] || 0, t); const k = Math.hypot(x / rx, z / rz); let d = (k - 1) * Math.min(rx, rz) * .92; if (wave && Math.abs(d) < .08) d -= wave(Math.atan2(x, z), q); const e = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2; return e > 0 && d > 0 ? Math.hypot(d, e) : Math.max(d, e); } }; };
export const fn = (c, r, f) => ({ c, r, f });

export class Sculpt {
  constructor(cell) { this.cell = cell; this.ops = []; this.disp = null; this.weights = null; }
  add(p, k = .02, mat = 0, g = 0) { this.ops.push({ ...p, k, mat, g, m: 0 }); return this; }
  sub(p, k = .01, mat = -1) { this.ops.push({ ...p, k, mat, m: 1 }); return this; }
  // both sides at once: f(side, mirror) where mirror flips x
  sym(f) { for (const s of [1, -1]) f(s, (x, y, z) => [x * s, y, z]); return this; }
  d(x, y, z, info) {
    let d = 1e3, be = 1e3, mat = 0, g = 0; for (const o of this.ops) {
      const q = Math.hypot(x - o.c[0], y - o.c[1], z - o.c[2]) - o.r, k = o.k; if (o.m) { if (q > k - d) continue; const e = -o.f(x, y, z), tag = o.mat >= 0 && e > d - .0012, h = Math.max(k - Math.abs(d - e), 0) / (k || 1); if (tag) mat = o.mat; d = Math.max(d, e) + h * h * k * .25; if (tag) be = d; }
      else { if (q > d + k) continue; const e = o.f(x, y, z); if (e < be) { be = e; mat = o.mat; g = o.g; } const h = Math.max(k - Math.abs(d - e), 0) / (k || 1); d = Math.min(d, e) - h * h * k * .25; }
    }
    if (this.disp && d < .05 && d > -.05) d -= this.disp(x, y, z, mat, g); if (info) { info.mat = mat; info.g = g; } return d;
  }
  mesh(cell = this.cell, lod = 0) {
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const o of this.ops) if (!o.m) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], o.c[i] - o.r); hi[i] = Math.max(hi[i], o.c[i] + o.r); } if (this.clip) { lo = lo.map((v, i) => Math.max(v, this.clip[0][i])); hi = hi.map((v, i) => Math.min(v, this.clip[1][i])); }
    lo = lo.map(v => v - cell * 2.5); const B = 6, n = hi.map((v, i) => Math.ceil((v + cell * 2.5 - lo[i]) / cell / B) * B + 1), [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz).fill(1), at = (i, j, k) => i + nx * (j + ny * k), P = (i, a) => lo[a] + i * cell;
    const R = cell * B * .87 * 1.55 + .012; const live = []; for (let k = 0; k < nz - 1; k += B) for (let j = 0; j < ny - 1; j += B) for (let i = 0; i < nx - 1; i += B) { const d = this.d(P(i + B / 2, 0), P(j + B / 2, 1), P(k + B / 2, 2)); if (Math.abs(d) > R) { const s = d < 0 ? -1 : 1; for (let c = 0; c <= B; c++) for (let b = 0; b <= B; b++) for (let a = 0; a <= B; a++) { const q = at(i + a, j + b, k + c); if (F[q] === 1) F[q] = s; } } else live.push([i, j, k]); }
    const done = new Uint8Array(F.length); for (const [i, j, k] of live) for (let c = 0; c <= B; c++) for (let b = 0; b <= B; b++) for (let a = 0; a <= B; a++) { const q = at(i + a, j + b, k + c); if (!done[q]) { done[q] = 1; F[q] = this.d(P(i + a, 0), P(j + b, 1), P(k + c, 2)) || 1e-7; } }
    const V = [], id = new Int32Array(F.length).fill(-1), E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (const [bi, bj, bk] of live) for (let k = bk; k < bk + B; k++) for (let j = bj; j < bj + B; j++) for (let i = bi; i < bi + B; i++) {
      const v = [0, 1, 2, 3, 4, 5, 6, 7].map(c => F[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]); let m = 0; for (let c = 0; c < 8; c++) if (v[c] < 0) m |= 1 << c; if (!m || m === 255) continue; let x = 0, y = 0, z = 0, q = 0;
      for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); x += mix(a & 1, b & 1, t); y += mix(a >> 1 & 1, b >> 1 & 1, t); z += mix(a >> 2, b >> 2, t); q++; } id[at(i, j, k)] = V.length; V.push([P(i, 0) + x / q * cell, P(j, 1) + y / q * cell, P(k, 2) + z / q * cell]);
    }
    const I = []; const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); };
    for (const [bi, bj, bk] of live) for (let k = Math.max(1, bk); k < bk + B; k++) for (let j = Math.max(1, bj); j < bj + B; j++) for (let i = Math.max(1, bi); i < bi + B; i++) { const s = F[at(i, j, k)] < 0; if (s !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], s); if (s !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], s); if (s !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], s); }
    const N = [], M = new Uint8Array(V.length), Gp = [], AO = new Uint8Array(V.length), info = {}, grad = (p, e) => { const g = [this.d(p[0] + e, p[1], p[2]) - this.d(p[0] - e, p[1], p[2]), this.d(p[0], p[1] + e, p[2]) - this.d(p[0], p[1] - e, p[2]), this.d(p[0], p[1], p[2] + e) - this.d(p[0], p[1], p[2] - e)], l = len3(g) || 1; return [g.map(v => v / l), l / (2 * e)]; };
    V.forEach((p, i) => { for (let q = 0; q < 2; q++) { const d = this.d(...p), [g, l] = grad(p, cell * .4), s = clamp(d / Math.max(l, .5), -cell * .5, cell * .5); for (let a = 0; a < 3; a++) p[a] -= g[a] * s; } N[i] = grad(p, cell * (lod ? .8 : .45))[0]; });
    V.forEach((p, i) => { const nr = N[i]; this.d(p[0] - nr[0] * .0004, p[1] - nr[1] * .0004, p[2] - nr[2] * .0004, info); M[i] = info.mat; Gp[i] = info.g;
      const t = Math.abs(nr[1]) < .9 ? [nr[2], 0, -nr[0]] : [0, -nr[2], nr[1]], tl = len3(t), T = t.map(v => v / tl), U = [nr[1] * T[2] - nr[2] * T[1], nr[2] * T[0] - nr[0] * T[2], nr[0] * T[1] - nr[1] * T[0]]; let o = 0, w = 0; const S = this.aoR || .05; for (let q = 0; q < 9; q++) { const an = q * 2.4, sp = q ? .9 : 0, dr = [0, 1, 2].map(a => nr[a] + (T[a] * Math.cos(an) + U[a] * Math.sin(an)) * sp), dl = len3(dr); for (const h of [.12, .4, 1]) { const D = S * h, e = this.d(p[0] + dr[0] / dl * D, p[1] + dr[1] / dl * D, p[2] + dr[2] / dl * D); o += clamp((D / dl - e) / D) / (1 + h); w += 1 / (1 + h); } } AO[i] = Math.round(255 * clamp(1 - o / w * 1.55)); });
    // bone weights: each vertex starts with a guess, then neighbours are averaged so joints bend smoothly
    const nb = this.nb || 1, W = V.map((p, i) => { const w = new Float32Array(nb); if (!this.weights) w[0] = 1; else for (const [b, v] of this.weights(p, Gp[i], M[i])) w[b] += v; const s = w.reduce((a, b) => a + b, 0) || 1; return w.map(v => v / s); });
    if (this.soft && nb > 1) { const adj = V.map(() => new Set()); for (let i = 0; i < I.length; i += 3) for (let a = 0; a < 3; a++) { adj[I[i + a]].add(I[i + (a + 1) % 3]); adj[I[i + (a + 1) % 3]].add(I[i + a]); } let A = W; for (let q = 0; q < Math.ceil(this.soft / (lod ? 2 : 1)); q++) { A = A.map((w, i) => { const r = Float32Array.from(w); for (const j of adj[i]) for (let b = 0; b < nb; b++) r[b] += A[j][b]; const s = adj[i].size + 1; for (let b = 0; b < nb; b++) r[b] /= s; return r; }); } A.forEach((w, i) => W[i] = w); }
    const Bn = new Uint8Array(V.length * 2), Bw = new Uint8Array(V.length); W.forEach((w, i) => { let a = 0, b = -1; for (let j = 1; j < nb; j++) if (w[j] > w[a]) a = j; for (let j = 0; j < nb; j++) if (j !== a && w[j] > .004 && (b < 0 || w[j] > w[b])) b = j; Bn[i * 2] = a; Bn[i * 2 + 1] = b < 0 ? a : b; Bw[i] = b < 0 ? 0 : Math.round(255 * w[b] / (w[a] + w[b])); });
    return { V, N, I, M, AO, Bn, Bw };
  }
}
// quantise and lay out as separate delta-coded streams, which compress far better
export const pack = m => {
  const n = m.V.length, lo = [0, 1, 2].map(a => Math.min(...m.V.map(v => v[a]))), hi = [0, 1, 2].map(a => Math.max(...m.V.map(v => v[a]))), sc = hi.map((h, a) => (h - lo[a]) / 65535 || 1e-9), out = []; const split = f => { const a = Buffer.alloc(n), b = Buffer.alloc(n); let p = 0; for (let i = 0; i < n; i++) { const v = f(i), d = (v - p) & 65535; p = v; const z = ((d << 1) ^ (d & 32768 ? 65535 : 0)) & 65535; a[i] = z & 255; b[i] = z >> 8; } out.push(a, b); };
  for (let a = 0; a < 3; a++) split(i => Math.round((m.V[i][a] - lo[a]) / sc[a])); const by = f => { const b = Buffer.alloc(n); let p = 0; for (let i = 0; i < n; i++) { const v = f(i) & 255; b[i] = (v - p) & 255; p = v; } out.push(b); }; for (let a = 0; a < 3; a++) by(i => Math.round(m.N[i][a] * 127)); by(i => m.M[i]); by(i => m.AO[i]); by(i => m.Bn[i * 2]); by(i => m.Bn[i * 2 + 1]); by(i => m.Bw[i]);
  const L = m.I.length, ia = [0, 1, 2, 3].map(() => Buffer.alloc(L)); let p = 0; for (let i = 0; i < L; i++) { const d = m.I[i] - p; p = m.I[i]; const z = (d << 1) ^ (d >> 31); for (let b = 0; b < 4; b++) ia[b][i] = z >>> (b * 8) & 255; } out.push(ia[0], ia[1], ia[2]); return { head: { n, i: L, lo, sc }, data: Buffer.concat(out) };
};
