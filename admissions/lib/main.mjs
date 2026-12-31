// Starts the admissions function on Supabase.
import postgres from 'postgres';
import { makeApi } from './api.mjs';
import { makeStore } from './store.mjs';
const env = Deno.env.toObject();
const secret = Object.values(JSON.parse(env.SUPABASE_SECRET_KEYS || '{}'))[0];
const sql = postgres(env.SUPABASE_DB_URL, { max: 2, prepare: false, idle_timeout: 20 });
const store = makeStore(sql, { url: env.SUPABASE_URL, key: secret || env.SUPABASE_SERVICE_ROLE_KEY, legacy: !secret });
// The school's private settings are in the database, where only this function reads them. They are read again every minute.
let api, until = 0;
Deno.serve(async req => {
  if (Date.now() > until) {
    try { const rows = await sql`select name, value from admissions.settings`; api = makeApi(store, Object.fromEntries(rows.map(r => [r.name, r.value]))); until = Date.now() + 60e3; }
    catch (e) { console.error('settings not read', e?.message); if (!api) return new Response('', { status: 503 }); }
  }
  return api(req);
});
