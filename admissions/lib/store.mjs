// Keeps records in the database and document files in a private bucket.
const BUCKET = 'admission-documents';
export function makeStore(sql, { url, key, legacy, fetch: go = fetch }) {
  // The database refuses empty characters and half emoji, which a phone can paste or a length limit can cut.
  const safe = d => sql.json(JSON.parse(JSON.stringify(d), (k, v) => typeof v === 'string' ? v.replaceAll('\0', '').toWellFormed() : v));
  const files = async (method, path, body, type) => {
    const r = await go(`${url}/storage/v1/${path}`, { method, body, headers: { apikey: key, ...(legacy ? { authorization: 'Bearer ' + key } : {}), ...(type ? { 'content-type': type } : {}) } });
    if (!r.ok && r.status !== 404 && !(r.status === 400 && method === 'GET')) throw new Error(`file storage answered ${r.status}`);
    return r;
  };
  return {
    async read(k) { const [r] = await sql`select data, version from admissions.records where key = ${k}`; return r ? { data: r.data, version: String(r.version) } : null; },
    // These two answer whether the change was made, so two people can't overwrite each other.
    async create(k, data) { return (await sql`insert into admissions.records (key, data) values (${k}, ${safe(data)}) on conflict (key) do nothing returning key`).length === 1; },
    async replace(k, data, version) { return (await sql`update admissions.records set data = ${safe(data)}, version = version + 1, updated_at = now() where key = ${k} and version = ${version} returning key`).length === 1; },
    async remove(k) { await sql`delete from admissions.records where key = ${k}`; },
    async list(prefix) { return (await sql`select data from admissions.records where key like ${prefix.replace(/[\\%_]/g, '\\$&') + '%'}`).map(r => r.data); },
    async putFile(p, bytes, type) { const r = await files('POST', `object/${BUCKET}/${p}`, bytes, type); if (!r.ok) throw new Error('file was not saved'); },
    async getFile(p) { const r = await files('GET', `object/authenticated/${BUCKET}/${p}`); return r.ok ? r.arrayBuffer() : null; },
    async removeFiles(ps) { if (ps.length) await files('DELETE', `object/${BUCKET}`, JSON.stringify({ prefixes: ps }), 'application/json'); }
  };
}
