import test from 'node:test'; import assert from 'node:assert/strict';
import { makeApi } from '../lib/api.mjs'; import { DOCS } from '../../docs/admissions/shared.js'; import { store as open, close, env } from './mem.mjs';
test.after(close);
const O = 'https://school.test';
const F = { 'student-name': 'Aarav', 'student-dob': '2020-06-14', 'student-gender': 'Male', 'student-class': 'Class 1', 'student-category': 'General', 'father-name': 'Rohit', 'father-mobile': '9000000001', 'addr-full': '12 Lane', 'addr-city': 'Dehradun', 'addr-pin': '248001', 'decl-name': 'Rohit', 'decl-date': '2026-12-31', 'evil': 'x' };
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(50)]);
async function rig() { const store = await open(), api = makeApi(store, env);
  const user = () => { let c = ''; return async (method, p, body, h = {}) => { const r = await api(new Request('https://x.supabase.co/functions/v1/admissions/' + p, { method, headers: { origin: O, ...(c ? { authorization: 'Bearer ' + c } : {}), ...h }, body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body) })); const t = r.headers.get('content-type') === 'application/json' ? await r.json() : await r.arrayBuffer(); if (t.pass) c = t.pass; return { s: r.status, d: t, h: r.headers }; }; };
  return { store, user }; }
async function ready() { const r = await rig(), staff = r.user(); await staff('POST', 'setup', { mobile: '9000000009', code: env.SETUP_CODE, password: 'long-password', name: 'Office' });
  const inv = async m => (await staff('POST', 'apps', { mobile: m, child: 'Aarav' })).d; const a = await inv('9000000001'), b = await inv('9000000002');
  const pa = r.user(), pb = r.user(); await pa('POST', 'parent', { id: a.id, mobile: a.mobile, code: a.code }); await pb('POST', 'parent', { id: b.id, mobile: b.mobile, code: b.code }); return { ...r, staff, a, b, pa, pb }; }

test('staff setup and sign in', async () => { const { user } = await rig(), u = user(), S = { mobile: '9000000009', code: env.SETUP_CODE, password: 'long-password', name: 'Office' };
  assert.equal((await u('POST', 'setup', { ...S, code: 'wrong' })).s, 401); assert.equal((await u('POST', 'setup', { ...S, mobile: '9000000008' })).s, 401); assert.equal((await u('POST', 'setup', { ...S, password: 'short' })).s, 400);
  assert.equal((await u('POST', 'setup', S)).s, 200); assert.equal((await user()('POST', 'setup', S)).s, 409);
  assert.equal((await u('GET', 'me')).d.role, 'staff'); const v = user(); assert.equal((await v('POST', 'login', { mobile: '9000000009', password: 'nope' })).s, 401); assert.equal((await v('POST', 'login', { mobile: '+91 90000 00009', password: 'long-password' })).s, 200); });
test('wrong tries lock, even all at once', async () => { const { a, user } = await ready(), u = user(); const r = await Promise.all(Array.from({ length: 14 }, () => u('POST', 'parent', { id: a.id, mobile: a.mobile, code: 'bad' }))); assert.equal(r.filter(x => x.s === 401).length, 8); assert.equal((await u('POST', 'parent', { id: a.id, mobile: a.mobile, code: a.code })).s, 429); });
test('a parent reaches only their own form', async () => { const { a, b, pa, pb, user } = await ready(), no = user();
  assert.equal((await pa('GET', 'apps/' + a.id)).s, 200); await pb('PUT', `apps/${b.id}/docs/birth`, PNG);
  for (const [m, p, body] of [['GET', 'apps/' + b.id], ['PUT', 'apps/' + b.id, { f: F }], ['GET', `apps/${b.id}/docs/birth`], ['PUT', `apps/${b.id}/docs/birth`, PNG], ['DELETE', `apps/${b.id}/docs/birth`], ['GET', 'apps'], ['POST', 'apps', { mobile: '9000000003', child: 'x' }], ['DELETE', 'apps/' + a.id], ['POST', `apps/${a.id}/status`, { status: 'Admitted' }], ['POST', `apps/${a.id}/code`]]) {
    assert.equal((await pa(m, p, body)).s, 403, m + ' ' + p); assert.equal((await no(m, p, body)).s, 401, 'signed out ' + p); }
  assert.equal((await user()('POST', 'parent', { id: a.id, mobile: b.mobile, code: a.code })).s, 401); });
test('a tampered or old sign-in fails', async () => { const { staff, a, pa, user, store } = await ready(); const fake = Buffer.from(JSON.stringify({ r: 'staff', m: '9000000009', v: 'x', x: 9e15 })).toString('base64url');
  assert.equal((await user()('GET', 'apps', undefined, { authorization: `Bearer ${fake}.abc` })).s, 401);
  await staff('POST', `apps/${a.id}/code`); assert.equal((await pa('GET', 'apps/' + a.id)).s, 401); assert.ok(!(await store.dump()).includes('long-password')); });
test('only the school page can call it', async () => { const { staff } = await ready(); const o = await staff('OPTIONS', 'apps'); assert.equal(o.s, 204); assert.equal(o.h.get('access-control-allow-origin'), O); assert.equal((await staff('GET', 'apps', undefined, { origin: 'https://bad.test' })).s, 403); assert.equal((await staff('POST', 'apps', { mobile: '9000000001', child: 'x' }, { origin: 'https://bad.test' })).s, 403); });
test('draft, submit, check, lock', async () => { const { staff, a, pa } = await ready(), p = 'apps/' + a.id;
  assert.equal((await pa('PUT', p, { f: { 'student-name': 'A' } })).d.status, 'Not submitted'); assert.equal((await staff('POST', p + '/status', { status: 'Admitted' })).s, 409);
  const bad = await pa('PUT', p, { f: { ...F, 'addr-pin': '1' }, submit: true }); assert.equal(bad.s, 422); assert.equal(bad.d.errors[0][0], 'addr-pin');
  const ok = await pa('PUT', p, { f: F, submit: true }); assert.equal(ok.d.status, 'Submitted'); assert.ok(!('evil' in ok.d.f)); for (const k of ['code', 'v', 'note', 'log']) assert.ok(!(k in ok.d));
  await staff('POST', p + '/status', { status: 'Waiting for parent', note: 'secret' }); assert.ok(!JSON.stringify((await pa('GET', p)).d).includes('secret')); assert.equal((await pa('PUT', p, { f: F, submit: true })).d.status, 'Submitted');
  await staff('POST', p + '/status', { status: 'Admitted' }); assert.equal((await pa('PUT', p, { f: F, submit: true })).s, 403); assert.equal((await pa('PUT', p + '/docs/birth', PNG)).s, 403);
  const l = (await staff('GET', 'apps')).d.find(x => x.id === a.id); assert.equal(l.status, 'Admitted'); assert.ok(!('f' in l)); });
test('documents', async () => { const { staff, a, pa, store } = await ready(), p = `apps/${a.id}/docs/`;
  assert.equal((await pa('PUT', p + 'birth', Buffer.from('<html>'))).s, 400); assert.equal((await pa('PUT', p + 'other', PNG)).s, 404); assert.equal((await pa('PUT', p + 'birth', Buffer.concat([PNG, Buffer.alloc(4194304)]))).s, 413);
  await pa('PUT', p + 'birth?name=a.png', PNG); const r = await pa('PUT', p + 'birth?name=b.png', PNG); assert.equal(r.d.docs.birth.name, 'b.png'); const g = await staff('GET', p + 'birth'); assert.equal(g.d.byteLength, PNG.length); assert.equal(g.h.get('content-type'), 'image/png');
  const n = () => store.files.size; assert.equal(n(), 1);
  await Promise.all([pa('PUT', p + 'fpan', PNG), pa('PUT', p + 'mpan', PNG), staff('POST', `apps/${a.id}/status`, { status: 'Not submitted', note: 'n' })]); const x = (await staff('GET', 'apps/' + a.id)).d; assert.deepEqual(Object.keys(x.docs).sort(), ['birth', 'fpan', 'mpan']); assert.equal(x.note, 'n');
  await staff('DELETE', 'apps/' + a.id); assert.equal(n(), 0); assert.equal((await pa('GET', 'apps/' + a.id)).s, 401); });
test('eight documents at the same moment are all kept', async () => { const { a, pa, store } = await ready(), all = DOCS.map(d => d[0]);
  const r = await Promise.all(all.map(x => pa('PUT', `apps/${a.id}/docs/${x}`, PNG))); assert.deepEqual(r.map(x => x.s), all.map(() => 200)); assert.deepEqual(Object.keys((await pa('GET', 'apps/' + a.id)).d.docs).sort(), [...all].sort()); assert.equal(store.files.size, all.length); });
test('odd characters are saved safely', async () => { const { a, pa } = await ready(), n = "O'Neil \\ %_ \u0000\u0007 आरव \ud83d"; assert.equal((await pa('PUT', 'apps/' + a.id, { f: { 'student-name': n } })).s, 200); });
