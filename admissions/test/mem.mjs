// Stand-in storage with the same promises as lib/store.mjs. With TEST_DB set, the real store runs on that database.
export const env = { SESSION_SECRET: 'x'.repeat(40), SETUP_CODE: 'setup-code-123', STAFF_NUMBERS: '9000000009', SITE_ORIGIN: 'https://school.test' };
export function mem() { const m = new Map(), files = new Map(), copy = x => structuredClone(x), s = { files, dump: async () => JSON.stringify([...m.values()]),
  async read(k) { const e = m.get(k); return e ? copy(e) : null; }, async create(k, data) { if (m.has(k)) return false; m.set(k, copy({ data, version: '1' })); return true; },
  async replace(k, data, version) { const e = m.get(k); if (e?.version !== version) return false; m.set(k, copy({ data, version: String(+version + 1) })); return true; },
  async remove(k) { m.delete(k); }, async list(p) { return [...m].filter(([k]) => k.startsWith(p)).map(([, e]) => copy(e.data)); },
  async putFile(p, b, type) { files.set(p, { b, type }); }, async getFile(p) { const f = files.get(p); return f ? new Uint8Array(f.b).buffer : null; }, async removeFiles(ps) { ps.forEach(p => files.delete(p)); } }; return s; }
// Answers like Supabase's file storage, for the parts the store uses.
export const bucket = files => async (url, { method, body, headers }) => { if (!headers.apikey) return new Response('', { status: 401 });
  const p = decodeURIComponent(new URL(url).pathname).replace(/^\/storage\/v1\/object\/(authenticated\/)?admission-documents\/?/, '');
  if (method === 'POST') { files.set(p, { b: new Uint8Array(await new Response(body).arrayBuffer()), type: headers['content-type'] }); return new Response('{}'); }
  if (method === 'GET') { const f = files.get(p); return f ? new Response(f.b) : new Response('{}', { status: 400 }); }
  JSON.parse(body).prefixes.forEach(x => files.delete(x)); return new Response('[]'); };
let sql;
export async function store() { if (!process.env.TEST_DB) return mem();
  const { makeStore } = await import('../lib/store.mjs'); sql ??= (await import('postgres')).default(process.env.TEST_DB, { max: 10, prepare: false, onnotice() {} }); await sql`truncate admissions.records`;
  const files = new Map(); return { files, dump: async () => JSON.stringify(await sql`select data from admissions.records`), ...makeStore(sql, { url: 'http://files.test', key: 'k', fetch: bucket(files) }) }; }
export const close = () => sql?.end();
