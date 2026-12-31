// Runs the whole site on this machine with stand-in storage: node test/serve.mjs
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { makeApi } from '../lib/api.mjs'; import { mem, env } from './mem.mjs';
const api = makeApi(mem(), env), T = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
const csp = /Content-Security-Policy = "(.*)"/.exec(await readFile(new URL('../netlify.toml', import.meta.url), 'utf8'))[1];
http.createServer(async (q, s) => { const u = new URL(q.url, 'http://localhost:8123');
  if (u.pathname.startsWith('/api/')) { const c = []; for await (const x of q) c.push(x); const r = await api(new Request(u, { method: q.method, headers: q.headers, body: c.length ? Buffer.concat(c) : undefined })); s.writeHead(r.status, Object.fromEntries(r.headers)); return s.end(Buffer.from(await r.arrayBuffer())); }
  const p = u.pathname === '/' ? '/index.html' : u.pathname; try { const b = await readFile(new URL('../public' + p, import.meta.url)); s.writeHead(200, { 'content-type': T[p.split('.').pop()], 'content-security-policy': csp }); s.end(b); } catch { s.writeHead(404); s.end(); } }).listen(8123);
