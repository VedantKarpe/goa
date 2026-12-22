// node tools/build_movers.mjs <dev server, http://localhost:5173> <chrome.exe> : draws build_movers.js's pictures
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [, , url, chrome] = process.argv, here = import.meta.dirname, out = path.join(here, '../web/public/data/goa/movers'), port = 9700 + Math.floor(Math.random() * 90);
const ch = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'mov-'))}`, '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-first-run', 'about:blank'], { stdio: 'ignore' }), wait = t => new Promise(r => setTimeout(r, t));
let ws; for (let k = 0; k < 50 && !ws; k++) { try { const p = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch { /* not up yet */ } await wait(200); }
setTimeout(() => { console.error('gave up'); ch.kill(); process.exit(1); }, 40000);
if (ws.readyState !== 1) await new Promise(r => ws.addEventListener('open', r)); let id = 0; const send = (method, params) => new Promise(r => { const i = ++id; ws.addEventListener('message', m => { const d = JSON.parse(m.data); if (d.id === i) r(d.result); }); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.navigate', { url: `${url}/data/railways.json` }); await wait(1500);
const r = await send('Runtime.evaluate', { expression: `${fs.readFileSync(path.join(here, 'build_movers.js'), 'utf8')}; buildMovers()`, awaitPromise: true, returnByValue: true }); ch.kill();
if (r.exceptionDetails) { console.error(r.exceptionDetails.exception?.description); process.exit(1); }
fs.mkdirSync(out, { recursive: true }); for (const [k, v] of Object.entries(r.result.value)) { const b = Buffer.from(v.split(',')[1], 'base64'); fs.writeFileSync(path.join(out, `${k}.webp`), b); console.log(k, b.length); }
process.exit(0);
