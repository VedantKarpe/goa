/** A gzipped file, unpacked (by the browser, or in code where it cannot). A server may have unpacked it on the way. */
export async function unzip(url: string): Promise<ArrayBuffer> {
  const r = await get(url); const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2); if (h[0] !== 0x1f || h[1] !== 0x8b) return b;
  if (typeof DecompressionStream !== 'undefined') return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const { gunzipSync } = await import('three/examples/jsm/libs/fflate.module.js'); return gunzipSync(new Uint8Array(b)).slice().buffer as ArrayBuffer;
}
/** A file, asked for again when the line drops (phones on the move): after half a second, two and five, and given up after 20 s without an answer. */
export async function get(url: string): Promise<Response> {
  for (const wait of [500, 2000, 5000, 0]) { let r: Response | null = null; const stop = new AbortController(), t = setTimeout(() => stop.abort(), 20000); try { r = await fetch(url, { signal: stop.signal }); if (/text\/html/.test(r.headers.get('content-type') ?? '')) r = await fetch(url, { signal: stop.signal, cache: 'reload' }); /* (a web page kept in the file's place: vite.config.ts, selfHeal) */ } catch (e) { if (!wait) throw e; } finally { clearTimeout(t); } if (r?.ok) return r; if (r && (r.status < 500 || !wait)) throw new Error(`${r.status} ${url}`); await new Promise(d => setTimeout(d, wait)); }
  throw new Error(url);
}
