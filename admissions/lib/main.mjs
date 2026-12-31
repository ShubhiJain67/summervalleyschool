// Starts the admissions function on Supabase.
import postgres from 'postgres';
import { makeApi } from './api.mjs';
import { makeStore } from './store.mjs';
const env = Deno.env.toObject();
const secret = Object.values(JSON.parse(env.SUPABASE_SECRET_KEYS || '{}'))[0];
const sql = postgres(env.SUPABASE_DB_URL, { max: 2, prepare: false, idle_timeout: 20 });
Deno.serve(makeApi(makeStore(sql, { url: env.SUPABASE_URL, key: secret || env.SUPABASE_SERVICE_ROLE_KEY, legacy: !secret }), env));
