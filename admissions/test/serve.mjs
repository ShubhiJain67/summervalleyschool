// Runs the page on 8123 and the admissions function on 8124, with stand-in storage: node test/serve.mjs
// With API_AT set to a running function, only the page is served.
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { makeApi } from '../lib/api.mjs'; import { mem, env } from './mem.mjs';
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' }, AT = process.env.API_AT || 'http://localhost:8124/admissions', B = '/summervalleyschool/admissions/';
if (!process.env.API_AT) { const api = makeApi(mem(), { ...env, SITE_ORIGIN: 'http://localhost:8123' });
  http.createServer(async (q, s) => { const c = []; for await (const x of q) c.push(x); const r = await api(new Request(new URL(q.url, 'http://localhost:8124'), { method: q.method, headers: q.headers, body: c.length ? Buffer.concat(c) : undefined })); s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(Buffer.from(await r.arrayBuffer())); }).listen(8124); }
http.createServer(async (q, s) => { const u = new URL(q.url, 'http://localhost:8123'); if (!u.pathname.startsWith(B)) { s.writeHead(302, { location: B }); return s.end(); }
  const p = u.pathname.slice(B.length) || 'index.html'; try { let b = p === 'config.js' ? `export const API = '${AT}';` : await readFile(new URL('../../docs/admissions/' + p, import.meta.url)); if (p === 'index.html') b = b.toString().replace('connect-src ', `connect-src ${new URL(AT).origin} `);
    s.writeHead(200, { 'content-type': T[p.split('.').pop()] }); s.end(b); } catch { s.writeHead(404); s.end(); } }).listen(8123);
