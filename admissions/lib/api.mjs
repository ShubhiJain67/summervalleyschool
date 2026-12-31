import { createHmac, randomBytes, randomInt, scrypt as _s, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ALL, DOCS, OPEN, STATUS, clean, errors, missing, problem } from '../public/shared.js';
const scrypt = promisify(_s);
const MAX_DOC = 4 * 1024 * 1024, LOCK = 15 * 60e3, TRIES = 8;
class Stop extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const stop = (s, m) => { throw new Stop(s, m); };
const mobile = v => { const m = clean({ type: 'mobile' }, v); return /^[6-9]\d{9}$/.test(m) ? m : stop(400, 'Enter a 10-digit mobile number.'); };
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const hash = async (t, salt = randomBytes(16).toString('hex')) => salt + ':' + (await scrypt(t, salt, 32)).toString('hex');
const matches = async (t, h) => same(await hash(t, h.split(':')[0]), h);
const json = (d, status = 200, headers = {}) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });
const log = (a, what) => { a.log = [...(a.log || []).slice(-79), { at: Date.now(), what }]; };
const kind = b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ? 'image/png' : b.subarray(0, 5).toString('latin1') === '%PDF-' ? 'application/pdf' : null;

export function makeApi(store, env) {
  const secret = env.SESSION_SECRET || '';
  const sign = t => createHmac('sha256', secret).update(t).digest('base64url');
  const cookie = (data, hours) => { const p = Buffer.from(JSON.stringify({ ...data, x: Date.now() + hours * 36e5 })).toString('base64url'); return { 'set-cookie': `__Host-s=${p}.${sign(p)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${hours * 3600}` }; };
  const out = { 'set-cookie': '__Host-s=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0' };
  const get = k => store.get(k, { type: 'json' });
  // Changes a record only if nobody else changed it in between; otherwise reads it again.
  async function change(key, fn) {
    for (let i = 0; i < 6; i++) {
      const cur = await store.getWithMetadata(key, { type: 'json' });
      if (!cur) stop(404, 'This was not found.');
      const next = await fn(cur.data);
      const r = await store.setJSON(key, next, { onlyIfMatch: cur.etag });
      if (r.modified) return next;
    }
    stop(409, 'Someone else is saving this now. Please try again.');
  }
  async function who(req) {
    const m = /(?:^|;\s*)__Host-s=([^;.]+)\.([^;]+)/.exec(req.headers.get('cookie') || '');
    if (!m || !same(sign(m[1]), m[2])) return null;
    const s = JSON.parse(Buffer.from(m[1], 'base64url'));
    if (s.x < Date.now()) return null;
    if (s.r === 'staff') { const r = await get('staff/' + s.m); return r && r.v === s.v && staffNumbers().includes(s.m) ? { role: 'staff', mobile: s.m, name: r.name } : null; }
    const a = await get('apps/' + s.a); return a && a.v === s.v ? { role: 'parent', app: s.a, mobile: a.mobile } : null;
  }
  const staffNumbers = () => (env.STAFF_NUMBERS || '').split(',').map(x => x.trim()).filter(Boolean);
  // Too many wrong tries locks that number or link for 15 minutes. The try is counted before it is checked.
  async function guarded(key, check) {
    const k = 'tries/' + key, now = Date.now(); let n;
    for (let i = 0; ; i++) {
      if (i > 20) stop(429, 'Please wait a moment and try again.');
      const cur = await store.getWithMetadata(k, { type: 'json' }), t = cur && cur.data.until > now ? cur.data : { n: 0 };
      if (t.n >= TRIES) stop(429, 'Too many wrong tries. Please wait 15 minutes.');
      n = { n: t.n + 1, until: now + LOCK };
      if ((await store.setJSON(k, n, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true })).modified) break;
    }
    const ok = await check(); if (ok) await store.delete(k); return ok;
  }
  const newCode = () => String(randomInt(0, 1e6)).padStart(6, '0');
  const ID = /^[A-Za-z0-9_-]{22}$/;

  async function route(req) {
    if (secret.length < 32) stop(500, 'The site is not set up yet.');
    const url = new URL(req.url), path = url.pathname.replace(/^\/api\//, '').split('/'), M = req.method;
    if (M !== 'GET') {
      const o = req.headers.get('origin'); if (o !== url.origin) stop(403, 'Please open the form from the school link.');
      if (Number(req.headers.get('content-length') || 0) > MAX_DOC + 1000) stop(413, 'This file is too large.');
    }
    const body = async () => { const t = await req.text(); if (t.length > 60000) stop(413, 'Too much text.'); try { const b = JSON.parse(t || '{}'); if (b && typeof b === 'object') return b; } catch {} stop(400, 'Please try again.'); };
    const at = `${M} ${path[0]}`;

    if (at === 'POST setup') { // first sign-in of a staff number: the person chooses the password
      const b = await body(), m = mobile(b.mobile), pw = String(b.password || ''), name = String(b.name || '').trim().slice(0, 80);
      if (pw.length < 10 || pw.length > 200) stop(400, 'Choose a password of at least 10 characters.');
      if (!name) stop(400, 'Enter your name.');
      const ok = await guarded('setup-' + m, async () => staffNumbers().includes(m) && (env.SETUP_CODE || '').length >= 10 && same(sign(String(b.code || '').trim()), sign(env.SETUP_CODE)));
      if (!ok) stop(401, 'This number and setup code do not match.');
      const rec = { name, pw: await hash(pw), v: randomBytes(6).toString('hex') };
      if (!(await store.setJSON('staff/' + m, rec, { onlyIfNew: true })).modified) stop(409, 'This number is already set up. Please sign in.');
      return json({ role: 'staff', name }, 200, cookie({ r: 'staff', m, v: rec.v }, 12));
    }
    if (at === 'POST login') {
      const b = await body(), m = mobile(b.mobile); let r;
      const ok = await guarded('staff-' + m, async () => { r = staffNumbers().includes(m) ? await get('staff/' + m) : null; const good = await matches(String(b.password || '').slice(0, 200), r?.pw || 'none:none'); return !!r && good; });
      if (!ok) stop(401, 'The mobile number or password is not right.');
      return json({ role: 'staff', name: r.name }, 200, cookie({ r: 'staff', m, v: r.v }, 12));
    }
    if (at === 'POST parent') {
      const b = await body(), m = mobile(b.mobile), id = String(b.id || ''); if (!ID.test(id)) stop(400, 'Please open the link from the school again.');
      let a = await get('apps/' + id); if (!a) stop(401, 'This link no longer works. Please ask the school for a new one.');
      const ok = await guarded('parent-' + id, async () => { const c = await matches(String(b.code || '').trim().slice(0, 20), a.code); return c && a.mobile === m; });
      if (!ok) stop(401, 'The mobile number or code is not right.');
      return json({ role: 'parent', app: id }, 200, cookie({ r: 'parent', a: id, v: a.v }, 24));
    }
    if (at === 'POST logout') return json({}, 200, out);
    const me = await who(req);
    if (at === 'GET me') return json(me || { role: null });
    if (!me) stop(401, 'Please sign in again.');
    const staff = me.role === 'staff', by = staff ? me.name : 'Parent';
    if (path[0] !== 'apps') stop(404, 'Not found.');

    if (path.length === 1) {
      if (!staff) stop(403, 'Only school staff can do this.');
      if (M === 'GET') {
        const { blobs } = await store.list({ prefix: 'apps/' }), list = [];
        for (let i = 0; i < blobs.length; i += 20) list.push(...await Promise.all(blobs.slice(i, i + 20).map(b => get(b.key))));
        return json(list.filter(Boolean).sort((a, b) => b.created - a.created).map(a => ({ id: a.id, ref: a.ref, child: a.f['student-name'] || a.child, cls: a.f['student-class'] || '', mobile: a.mobile, father: a.f['father-name'] || '', mother: a.f['mother-name'] || '', status: a.status, created: a.created, submitted: a.submitted || null, missing: missing(a).docs.length })));
      }
      if (M === 'POST') {
        const b = await body(), m = mobile(b.mobile), child = String(b.child || '').trim().slice(0, 150); if (!child) stop(400, "Enter the child's name.");
        const id = randomBytes(16).toString('base64url'), code = newCode(), A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
        const a = { id, ref: 'SVS27-' + Array.from({ length: 5 }, () => A[randomInt(A.length)]).join(''), mobile: m, child, code: await hash(code), v: randomBytes(6).toString('hex'), status: STATUS[0], f: {}, docs: {}, note: '', created: Date.now() };
        log(a, 'Form created by ' + by); await store.setJSON('apps/' + id, a, { onlyIfNew: true });
        return json({ id, ref: a.ref, code, mobile: m, child });
      }
    }
    const id = path[1], key = 'apps/' + id;
    if (!ID.test(id || '')) stop(404, 'Not found.');
    if (!staff && me.app !== id) stop(403, 'You can open only your own form.');
    const mayEdit = a => { if (!staff && !OPEN.includes(a.status)) stop(403, 'The school has already checked this form. Please contact the office to change it.'); };
    const view = a => { const { code, v, note, log: l, ...rest } = a; return staff ? { ...rest, note, log: l } : rest; };

    if (path.length === 2) {
      if (M === 'GET') { const a = await get(key); return a ? json(view(a)) : stop(404, 'This form was not found.'); }
      if (M === 'PUT') {
        const b = await body(), f = {};
        for (const x of ALL) { const v = clean(x, b.f?.[x.id]); if (v) f[x.id] = v; }
        if (b.submit) { const e = errors(f); if (e.length) return json({ error: 'Please check the answers.', errors: e }, 422); }
        else for (const x of ALL) if (x.opts && f[x.id] && problem(x, f[x.id])) delete f[x.id];
        return json(view(await change(key, a => {
          mayEdit(a); if (!b.submit && a.status !== STATUS[0]) stop(409, 'This form is already submitted. Press Submit to send your changes.');
          a.f = f;
          if (b.submit) { log(a, (a.submitted ? 'Changed by ' : 'Submitted by ') + by); a.submitted ||= Date.now(); a.updated = Date.now(); a.by = staff ? 'office' : 'parent'; if (!staff || a.status === STATUS[0]) a.status = 'Submitted'; }
          return a;
        })));
      }
      if (M === 'DELETE') {
        if (!staff) stop(403, 'Only school staff can do this.');
        await store.delete(key); const { blobs } = await store.list({ prefix: 'docs/' + id + '/' });
        await Promise.all(blobs.map(b => store.delete(b.key))); return json({});
      }
    }
    if (path.length === 3 && M === 'POST') {
      if (!staff) stop(403, 'Only school staff can do this.');
      if (path[2] === 'status') {
        const b = await body(); if (!STATUS.includes(b.status)) stop(400, 'Choose a status.');
        return json(view(await change(key, a => { if (b.status !== a.status) { if (!a.submitted && b.status !== STATUS[0]) stop(409, 'This form has not been submitted yet.'); log(a, `Status set to ${b.status} by ${by}`); } a.status = b.status; a.note = String(b.note || '').slice(0, 2000); return a; })));
      }
      if (path[2] === 'code') { // a new code signs out anyone using the old one
        const code = newCode(), h = await hash(code), a = await change(key, a => { a.code = h; a.v = randomBytes(6).toString('hex'); log(a, 'New parent code made by ' + by); return a; });
        await store.delete('tries/parent-' + id); return json({ id, ref: a.ref, code, mobile: a.mobile, child: a.f['student-name'] || a.child });
      }
    }
    if (path.length === 4 && path[2] === 'docs' && DOCS.some(d => d[0] === path[3])) {
      const k = path[3], label = DOCS.find(d => d[0] === k)[1];
      if (M === 'GET') {
        const a = await get(key), d = a?.docs[k]; const b = d && await store.get(`docs/${id}/${k}/${d.id}`, { type: 'arrayBuffer' });
        return b ? new Response(b, { headers: { 'content-type': d.type, 'content-disposition': `inline; filename="${k}.${{ 'image/jpeg': 'jpg', 'image/png': 'png' }[d.type] || 'pdf'}"`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } }) : stop(404, 'This document was not found.');
      }
      if (M === 'PUT' || M === 'DELETE') {
        const cur = await get(key); if (!cur) stop(404, 'This form was not found.'); mayEdit(cur);
        let doc = null, old;
        if (M === 'PUT') {
          const buf = Buffer.from(await req.arrayBuffer()); if (buf.length > MAX_DOC) stop(413, 'This file is too large.');
          const type = kind(buf); if (!type) stop(400, 'Use a JPG, PNG or PDF file.');
          doc = { id: randomBytes(9).toString('base64url'), type, size: buf.length, name: (url.searchParams.get('name') || label).replace(/[\u0000-\u001f]/g, '').slice(0, 120) };
          await store.set(`docs/${id}/${k}/${doc.id}`, new Uint8Array(buf).buffer);
        }
        let a; try { a = await change(key, a => { mayEdit(a); old = a.docs[k]; if (doc) a.docs[k] = doc; else delete a.docs[k]; if (a.submitted) log(a, `${label} ${doc ? 'added' : 'removed'} by ${by}`); return a; }); }
        catch (e) { if (doc) await store.delete(`docs/${id}/${k}/${doc.id}`); throw e; }
        if (old) await store.delete(`docs/${id}/${k}/${old.id}`);
        return json(view(a));
      }
    }
    stop(404, 'Not found.');
  }
  return async req => { try { return await route(req); } catch (e) { if (e instanceof Stop) return json({ error: e.message }, e.status); console.error('api error', e?.name, e?.message); return json({ error: 'Something went wrong. Please try again.' }, 500); } };
}
