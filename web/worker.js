// Downloads and unpacks the sculpted bodies away from the page, so nothing on screen ever waits for them.
onmessage = async ({ data: { url, list, lod } }) => {
  try {
    const r = await fetch(url); if (!r.ok) throw Error(`${url}: ${r.status}`);
    const size = +r.headers.get('content-length') || 0; let got = 0, last = 0;
    const count = new TransformStream({ transform(c, o) { got += c.length; if (size && got / size - last > .02) { last = got / size; postMessage({ lod, p: Math.min(1, last) }); } o.enqueue(c); } });
    const d = new Uint8Array(await new Response(r.body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    let o = 0;
    for (const { k, n, i: L } of list) { // positions, then normals and weights, then triangles: all stored as differences
      const S = 20, b = new ArrayBuffer(n * S), u16 = new Uint16Array(b), u8 = new Uint8Array(b);
      for (let a = 0; a < 3; a++) { let p = 0; for (let i = 0; i < n; i++) { const z = d[o + i] | d[o + n + i] << 8, e = (z >>> 1) ^ -(z & 1); p = (p + e) & 65535; u16[i * (S / 2) + a] = p; } o += 2 * n; }
      for (let a = 0; a < 8; a++) { let p = 0; for (let i = 0; i < n; i++) { p = (p + d[o + i]) & 255; u8[i * S + 8 + a] = p; } o += n; }
      const I = n < 65536 ? new Uint16Array(L) : new Uint32Array(L); let p = 0; for (let i = 0; i < L; i++) { const z = d[o + i] | d[o + L + i] << 8 | d[o + 2 * L + i] << 16; p += (z >>> 1) ^ -(z & 1); I[i] = p; } o += 3 * L;
      postMessage({ lod, k, b, I }, [b, I.buffer]);
    }
    postMessage({ lod, done: true });
  } catch (e) { postMessage({ lod, error: String(e && e.message || e) }); }
};
