// Made by 'npm run build' in admissions/. Change the files in admissions/lib instead.

// lib/main.mjs
import postgres from "postgres";

// lib/api.mjs
import { createHmac, randomBytes, randomInt, scrypt as _s, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Buffer } from "node:buffer";

// ../docs/admissions/shared.js
var CLASSES = ["Nursery", "LKG", "UKG", ...Array.from({ length: 12 }, (_, i) => "Class " + (i + 1))];
var STATUS = ["Not submitted", "Submitted", "Waiting for parent", "Verified", "Admitted", "Not admitted"];
var OPEN = ["Not submitted", "Submitted", "Waiting for parent"];
var PARTS = [
  { n: 1, id: "student", t: "Student details", f: [
    ["name", "Student's full name", "text", 1, "As per birth certificate"],
    ["dob", "Date of birth", "date", 1],
    ["gender", "Gender", "pick", 1, "", ["Male", "Female"]],
    ["class", "Class applying for", "select", 1, "", CLASSES],
    ["blood", "Blood group", "select", 0, "", ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]],
    ["aadhaar", "Aadhaar No. of student", "aadhaar", 0, "12 digits"],
    ["religion", "Religion", "text", 0],
    ["category", "Category", "pick", 1, "", ["General", "OBC", "SC", "ST"]]
  ] },
  { n: 2, id: "prev", t: "Previous school details", p: "Leave blank if this is the child's first school.", f: [
    ["school", "Previous school name", "text", 0, "", 0, 1],
    ["class", "Previous class", "text", 0],
    ["tc", "TC number", "text", 0]
  ] },
  { n: 3, id: "father", t: "Father's details", f: [
    ["name", "Father's full name", "text", 0, "As per Aadhaar"],
    ["job", "Occupation", "text", 0],
    ["mobile", "Mobile No.", "mobile", 0, "10 digits"],
    ["email", "Email ID", "email", 0],
    ["aadhaar", "Aadhaar No.", "aadhaar", 0, "12 digits"],
    ["pan", "PAN No.", "pan", 0, "Like ABCPX1234Z"]
  ] },
  { n: 4, id: "mother", t: "Mother's details", f: [
    ["name", "Mother's full name", "text", 0, "As per Aadhaar"],
    ["job", "Occupation", "text", 0],
    ["mobile", "Mobile No.", "mobile", 0, "10 digits", 0, 1],
    ["aadhaar", "Aadhaar No.", "aadhaar", 0, "12 digits"],
    ["pan", "PAN No.", "pan", 0, "Like ABCPX1234Z"]
  ] },
  { n: 5, id: "addr", t: "Address details", f: [
    ["full", "Full residential address", "area", 1, "", 0, 1],
    ["city", "City", "text", 1],
    ["pin", "PIN code", "pin", 1, "6 digits"]
  ] },
  { n: 6, id: "docs", t: "Documents to be uploaded", p: "For verification. Attach clear scanned copies or photos: JPG, PNG or PDF. A PDF can be up to 4 MB.", f: [] },
  { n: 7, id: "decl", t: "Declaration by parent", f: [["name", "Parent name", "text", 1], ["date", "Date", "date", 1]] }
];
var DOCS = [["birth", "Student's birth certificate"], ["tc", "Student's transfer certificate (TC)"], ["faadhaar", "Father's Aadhaar card"], ["fpan", "Father's PAN card"], ["maadhaar", "Mother's Aadhaar card"], ["mpan", "Mother's PAN card"], ["photo", "Student's passport size photo"], ["caste", "Category certificate"]];
var ALL = PARTS.flatMap((p) => p.f.map(([k, label, type, req, hint, opts, wide]) => ({ id: p.id + "-" + k, part: p, label, type, req, hint, opts, wide })));
var LEN = { aadhaar: 12, mobile: 10, pin: 6 };
var iso = (d = /* @__PURE__ */ new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function clean(x, v) {
  v = String(v ?? "").trim().slice(0, x.type === "area" ? 600 : 150);
  if (LEN[x.type]) {
    v = v.replace(/\D/g, "");
    if (x.type === "mobile" && v.length > 10) v = v.replace(/^(91|0)/, "");
  }
  if (x.type === "pan") v = v.toUpperCase().replace(/\s/g, "");
  return v;
}
function problem(x, v) {
  if (!v) return x.req ? x.opts ? "Choose one." : "Please fill this in." : "";
  if (x.opts && !x.opts.includes(v)) return "Choose one.";
  if (x.type === "aadhaar" && !/^\d{12}$/.test(v)) return "Aadhaar number has 12 digits.";
  if (x.type === "pan" && !/^[A-Z]{5}\d{4}[A-Z]$/.test(v)) return "PAN is 5 letters, 4 digits and 1 letter.";
  if (x.type === "mobile" && !/^[6-9]\d{9}$/.test(v)) return "Enter a 10-digit mobile number starting with 6, 7, 8 or 9.";
  if (x.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return "Check the email address.";
  if (x.type === "pin" && !/^[1-9]\d{5}$/.test(v)) return "PIN code has 6 digits.";
  if (x.type === "date" && (!/^\d{4}-\d\d-\d\d$/.test(v) || v > iso(new Date(Date.now() + 864e5)) || v < "1990-01-01")) return "Check the date.";
  return "";
}
function errors(f) {
  const r = ALL.map((x) => [x.id, x.label, problem(x, f[x.id])]).filter((a) => a[2]);
  for (const [p, n] of [["father", "Father"], ["mother", "Mother"]]) if (f[p + "-mobile"] && !f[p + "-name"]) r.push([p + "-name", n + "'s name", "Enter the name that goes with this mobile number."]);
  if (!(f["father-name"] && f["father-mobile"]) && !(f["mother-name"] && f["mother-mobile"]) && !r.some((a) => /^(father|mother)-/.test(a[0])))
    r.push([f["mother-name"] ? "mother-mobile" : f["father-name"] ? "father-mobile" : "father-name", "Parent contact", "Enter the name and mobile number of at least one parent."]);
  return r;
}
var needed = (f) => DOCS.filter(([k]) => k === "tc" ? f["prev-school"] : k === "caste" ? f["student-category"] && f["student-category"] !== "General" : 1).map((d) => d[0]);
function missing(a) {
  const f = a.f || {}, n = [];
  for (const x of ALL) if (!x.req && !f[x.id] && x.part.id !== "prev") n.push(x.part.id === "student" ? x.label : x.part.t.split("'")[0] + "'s " + x.label.replace(/^\w+'s full /, ""));
  if (f["prev-school"]) {
    for (const k of ["prev-class", "prev-tc"]) if (!f[k]) n.push(ALL.find((x) => x.id === k).label);
  }
  return { fields: n, docs: DOCS.filter(([k]) => needed(f).includes(k) && !(a.docs || {})[k]).map((d) => d[1]) };
}

// lib/api.mjs
var scrypt = promisify(_s);
var MAX_DOC = 4 * 1024 * 1024;
var LOCK = 15 * 6e4;
var TRIES = 8;
var Stop = class extends Error {
  constructor(status, msg) {
    super(msg);
    this.status = status;
  }
};
var stop = (s, m) => {
  throw new Stop(s, m);
};
var mobile = (v) => {
  const m = clean({ type: "mobile" }, v);
  return /^[6-9]\d{9}$/.test(m) ? m : stop(400, "Enter a 10-digit mobile number.");
};
var same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
var hash = async (t, salt = randomBytes(16).toString("hex")) => salt + ":" + (await scrypt(t, salt, 32)).toString("hex");
var matches = async (t, h) => same(await hash(t, h.split(":")[0]), h);
var json = (d, status = 200, headers = {}) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers } });
var log = (a, what) => {
  a.log = [...(a.log || []).slice(-79), { at: Date.now(), what }];
};
var kind = (b) => b[0] === 255 && b[1] === 216 && b[2] === 255 ? "image/jpeg" : b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) ? "image/png" : b.subarray(0, 5).toString("latin1") === "%PDF-" ? "application/pdf" : null;
function makeApi(store2, env2) {
  const secret2 = env2.SESSION_SECRET || "";
  const sign = (t) => createHmac("sha256", secret2).update(t).digest("base64url");
  const pass = (data, hours) => {
    const p = Buffer.from(JSON.stringify({ ...data, x: Date.now() + hours * 36e5 })).toString("base64url");
    return p + "." + sign(p);
  };
  const get = async (k) => (await store2.read(k))?.data ?? null;
  async function change(key, fn) {
    for (let i = 0; i < 12; i++) {
      const cur = await store2.read(key);
      if (!cur) stop(404, "This was not found.");
      const next = await fn(cur.data);
      if (await store2.replace(key, next, cur.version)) return next;
    }
    stop(409, "Someone else is saving this now. Please try again.");
  }
  async function who(req) {
    const m = /^Bearer ([^.\s]+)\.(\S+)$/.exec(req.headers.get("authorization") || "");
    if (!m || !same(sign(m[1]), m[2])) return null;
    const s = JSON.parse(Buffer.from(m[1], "base64url"));
    if (s.x < Date.now()) return null;
    if (s.r === "staff") {
      const r = await get("staff/" + s.m);
      return r && r.v === s.v && staffNumbers().includes(s.m) ? { role: "staff", mobile: s.m, name: r.name } : null;
    }
    const a = await get("apps/" + s.a);
    return a && a.v === s.v ? { role: "parent", app: s.a, mobile: a.mobile } : null;
  }
  const staffNumbers = () => (env2.STAFF_NUMBERS || "").split(",").map((x) => x.trim()).filter(Boolean);
  async function guarded(key, check) {
    const k = "tries/" + key, now = Date.now();
    let n;
    for (let i = 0; ; i++) {
      if (i > 20) stop(429, "Please wait a moment and try again.");
      const cur = await store2.read(k), t = cur && cur.data.until > now ? cur.data : { n: 0 };
      if (t.n >= TRIES) stop(429, "Too many wrong tries. Please wait 15 minutes.");
      n = { n: t.n + 1, until: now + LOCK };
      if (cur ? await store2.replace(k, n, cur.version) : await store2.create(k, n)) break;
    }
    const ok = await check();
    if (ok) await store2.remove(k);
    return ok;
  }
  const newCode = () => String(randomInt(0, 1e6)).padStart(6, "0");
  const file = (id, k, d) => `${id}/${k}/${d.id}`;
  const ID = /^[A-Za-z0-9_-]{22}$/;
  async function route(req) {
    if (secret2.length < 32) stop(500, "The site is not set up yet.");
    const url = new URL(req.url), path = url.pathname.replace(/^.*?\/admissions\//, "").split("/"), M = req.method;
    if (M !== "GET") {
      if (Number(req.headers.get("content-length") || 0) > MAX_DOC + 1e3) stop(413, "This file is too large.");
    }
    const body = async () => {
      const t = await req.text();
      if (t.length > 6e4) stop(413, "Too much text.");
      try {
        const b = JSON.parse(t || "{}");
        if (b && typeof b === "object") return b;
      } catch {
      }
      stop(400, "Please try again.");
    };
    const at = `${M} ${path[0]}`;
    if (at === "POST setup") {
      const b = await body(), m = mobile(b.mobile), pw = String(b.password || ""), name = String(b.name || "").trim().slice(0, 80);
      if (pw.length < 10 || pw.length > 200) stop(400, "Choose a password of at least 10 characters.");
      if (!name) stop(400, "Enter your name.");
      const ok = await guarded("setup-" + m, async () => staffNumbers().includes(m) && (env2.SETUP_CODE || "").length >= 10 && same(sign(String(b.code || "").trim()), sign(env2.SETUP_CODE)));
      if (!ok) stop(401, "This number and setup code do not match.");
      const rec = { name, pw: await hash(pw), v: randomBytes(6).toString("hex") };
      if (!await store2.create("staff/" + m, rec)) stop(409, "This number is already set up. Please sign in.");
      return json({ pass: pass({ r: "staff", m, v: rec.v }, 12) });
    }
    if (at === "POST login") {
      const b = await body(), m = mobile(b.mobile);
      let r;
      const ok = await guarded("staff-" + m, async () => {
        r = staffNumbers().includes(m) ? await get("staff/" + m) : null;
        const good = await matches(String(b.password || "").slice(0, 200), r?.pw || "none:none");
        return !!r && good;
      });
      if (!ok) stop(401, "The mobile number or password is not right.");
      return json({ pass: pass({ r: "staff", m, v: r.v }, 12) });
    }
    if (at === "POST parent") {
      const b = await body(), m = mobile(b.mobile), id2 = String(b.id || "");
      if (!ID.test(id2)) stop(400, "Please open the link from the school again.");
      let a = await get("apps/" + id2);
      if (!a) stop(401, "This link no longer works. Please ask the school for a new one.");
      const ok = await guarded("parent-" + id2, async () => {
        const c = await matches(String(b.code || "").trim().slice(0, 20), a.code);
        return c && a.mobile === m;
      });
      if (!ok) stop(401, "The mobile number or code is not right.");
      return json({ pass: pass({ r: "parent", a: id2, v: a.v }, 24) });
    }
    const me = await who(req);
    if (at === "GET me") return json(me || { role: null });
    if (!me) stop(401, "Please sign in again.");
    const staff = me.role === "staff", by = staff ? me.name : "Parent";
    if (path[0] !== "apps") stop(404, "Not found.");
    if (path.length === 1) {
      if (!staff) stop(403, "Only school staff can do this.");
      if (M === "GET") {
        return json((await store2.list("apps/")).sort((a, b) => b.created - a.created).map((a) => ({ id: a.id, ref: a.ref, child: a.f["student-name"] || a.child, cls: a.f["student-class"] || "", mobile: a.mobile, father: a.f["father-name"] || "", mother: a.f["mother-name"] || "", status: a.status, created: a.created, submitted: a.submitted || null, missing: missing(a).docs.length })));
      }
      if (M === "POST") {
        const b = await body(), m = mobile(b.mobile), child = String(b.child || "").trim().slice(0, 150);
        if (!child) stop(400, "Enter the child's name.");
        const id2 = randomBytes(16).toString("base64url"), code = newCode(), A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
        const a = { id: id2, ref: "SVS27-" + Array.from({ length: 5 }, () => A[randomInt(A.length)]).join(""), mobile: m, child, code: await hash(code), v: randomBytes(6).toString("hex"), status: STATUS[0], f: {}, docs: {}, note: "", created: Date.now() };
        log(a, "Form created by " + by);
        await store2.create("apps/" + id2, a);
        return json({ id: id2, ref: a.ref, code, mobile: m, child });
      }
    }
    const id = path[1], key = "apps/" + id;
    if (!ID.test(id || "")) stop(404, "Not found.");
    if (!staff && me.app !== id) stop(403, "You can open only your own form.");
    const mayEdit = (a) => {
      if (!staff && !OPEN.includes(a.status)) stop(403, "The school has already checked this form. Please contact the office to change it.");
    };
    const view = (a) => {
      const { code, v, note, log: l, ...rest } = a;
      return staff ? { ...rest, note, log: l } : rest;
    };
    if (path.length === 2) {
      if (M === "GET") {
        const a = await get(key);
        return a ? json(view(a)) : stop(404, "This form was not found.");
      }
      if (M === "PUT") {
        const b = await body(), f = {};
        for (const x of ALL) {
          const v = clean(x, b.f?.[x.id]);
          if (v) f[x.id] = v;
        }
        if (b.submit) {
          const e = errors(f);
          if (e.length) return json({ error: "Please check the answers.", errors: e }, 422);
        } else for (const x of ALL) if (x.opts && f[x.id] && problem(x, f[x.id])) delete f[x.id];
        return json(view(await change(key, (a) => {
          mayEdit(a);
          if (!b.submit && a.status !== STATUS[0]) stop(409, "This form is already submitted. Press Submit to send your changes.");
          a.f = f;
          if (b.submit) {
            log(a, (a.submitted ? "Changed by " : "Submitted by ") + by);
            a.submitted ||= Date.now();
            a.updated = Date.now();
            a.by = staff ? "office" : "parent";
            if (!staff || a.status === STATUS[0]) a.status = "Submitted";
          }
          return a;
        })));
      }
      if (M === "DELETE") {
        if (!staff) stop(403, "Only school staff can do this.");
        const a = await get(key);
        if (!a) stop(404, "This form was not found.");
        await store2.removeFiles(Object.entries(a.docs).map(([k, d]) => file(id, k, d)));
        await store2.remove(key);
        return json({});
      }
    }
    if (path.length === 3 && M === "POST") {
      if (!staff) stop(403, "Only school staff can do this.");
      if (path[2] === "status") {
        const b = await body();
        if (!STATUS.includes(b.status)) stop(400, "Choose a status.");
        return json(view(await change(key, (a) => {
          if (b.status !== a.status) {
            if (!a.submitted && b.status !== STATUS[0]) stop(409, "This form has not been submitted yet.");
            log(a, `Status set to ${b.status} by ${by}`);
          }
          a.status = b.status;
          a.note = String(b.note || "").slice(0, 2e3);
          return a;
        })));
      }
      if (path[2] === "code") {
        const code = newCode(), h = await hash(code), a = await change(key, (a2) => {
          a2.code = h;
          a2.v = randomBytes(6).toString("hex");
          log(a2, "New parent code made by " + by);
          return a2;
        });
        await store2.remove("tries/parent-" + id);
        return json({ id, ref: a.ref, code, mobile: a.mobile, child: a.f["student-name"] || a.child });
      }
    }
    if (path.length === 4 && path[2] === "docs" && DOCS.some((d) => d[0] === path[3])) {
      const k = path[3], label = DOCS.find((d) => d[0] === k)[1];
      if (M === "GET") {
        const a = await get(key), d = a?.docs[k];
        const b = d && await store2.getFile(file(id, k, d));
        return b ? new Response(b, { headers: { "content-type": d.type, "content-disposition": `inline; filename="${k}.${{ "image/jpeg": "jpg", "image/png": "png" }[d.type] || "pdf"}"`, "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox" } }) : stop(404, "This document was not found.");
      }
      if (M === "PUT" || M === "DELETE") {
        const cur = await get(key);
        if (!cur) stop(404, "This form was not found.");
        mayEdit(cur);
        let doc = null, old;
        if (M === "PUT") {
          const buf = Buffer.from(await req.arrayBuffer());
          if (buf.length > MAX_DOC) stop(413, "This file is too large.");
          const type = kind(buf);
          if (!type) stop(400, "Use a JPG, PNG or PDF file.");
          doc = { id: randomBytes(9).toString("base64url"), type, size: buf.length, name: (url.searchParams.get("name") || label).replace(/[\u0000-\u001f]/g, "").slice(0, 120) };
          await store2.putFile(file(id, k, doc), new Uint8Array(buf), type);
        }
        let a;
        try {
          a = await change(key, (a2) => {
            mayEdit(a2);
            old = a2.docs[k];
            if (doc) a2.docs[k] = doc;
            else delete a2.docs[k];
            if (a2.submitted) log(a2, `${label} ${doc ? "added" : "removed"} by ${by}`);
            return a2;
          });
        } catch (e) {
          if (doc) await store2.removeFiles([file(id, k, doc)]);
          throw e;
        }
        if (old) await store2.removeFiles([file(id, k, old)]);
        return json(view(a));
      }
    }
    stop(404, "Not found.");
  }
  const allowed = (env2.SITE_ORIGIN || "").split(",").map((x) => x.trim()).filter(Boolean);
  return async (req) => {
    const o = req.headers.get("origin"), h = { "access-control-allow-origin": o || "", "access-control-allow-methods": "GET, POST, PUT, DELETE", "access-control-allow-headers": "authorization, content-type", "access-control-max-age": "600", vary: "origin" };
    if (!allowed.includes(o)) return json({ error: "Please open the form from the school link." }, 403);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    let r;
    try {
      r = await route(req);
    } catch (e) {
      if (!(e instanceof Stop)) console.error("admissions error", e?.name, e?.message);
      r = e instanceof Stop ? json({ error: e.message }, e.status) : json({ error: "Something went wrong. Please try again." }, 500);
    }
    for (const k in h) r.headers.set(k, h[k]);
    return r;
  };
}

// lib/store.mjs
var BUCKET = "admission-documents";
function makeStore(sql2, { url, key, legacy, fetch: go = fetch }) {
  const safe = (d) => sql2.json(JSON.parse(JSON.stringify(d), (k, v) => typeof v === "string" ? v.replaceAll("\0", "").toWellFormed() : v));
  const files = async (method, path, body, type) => {
    const r = await go(`${url}/storage/v1/${path}`, { method, body, headers: { apikey: key, ...legacy ? { authorization: "Bearer " + key } : {}, ...type ? { "content-type": type } : {} } });
    if (!r.ok && r.status !== 404 && !(r.status === 400 && method === "GET")) throw new Error(`file storage answered ${r.status}`);
    return r;
  };
  return {
    async read(k) {
      const [r] = await sql2`select data, version from admissions.records where key = ${k}`;
      return r ? { data: r.data, version: String(r.version) } : null;
    },
    // These two answer whether the change was made, so two people can't overwrite each other.
    async create(k, data) {
      return (await sql2`insert into admissions.records (key, data) values (${k}, ${safe(data)}) on conflict (key) do nothing returning key`).length === 1;
    },
    async replace(k, data, version) {
      return (await sql2`update admissions.records set data = ${safe(data)}, version = version + 1, updated_at = now() where key = ${k} and version = ${version} returning key`).length === 1;
    },
    async remove(k) {
      await sql2`delete from admissions.records where key = ${k}`;
    },
    async list(prefix) {
      return (await sql2`select data from admissions.records where key like ${prefix.replace(/[\\%_]/g, "\\$&") + "%"}`).map((r) => r.data);
    },
    async putFile(p, bytes, type) {
      const r = await files("POST", `object/${BUCKET}/${p}`, bytes, type);
      if (!r.ok) throw new Error("file was not saved");
    },
    async getFile(p) {
      const r = await files("GET", `object/authenticated/${BUCKET}/${p}`);
      return r.ok ? r.arrayBuffer() : null;
    },
    async removeFiles(ps) {
      if (ps.length) await files("DELETE", `object/${BUCKET}`, JSON.stringify({ prefixes: ps }), "application/json");
    }
  };
}

// lib/main.mjs
var env = Deno.env.toObject();
var secret = Object.values(JSON.parse(env.SUPABASE_SECRET_KEYS || "{}"))[0];
var sql = postgres(env.SUPABASE_DB_URL, { max: 2, prepare: false, idle_timeout: 20 });
var store = makeStore(sql, { url: env.SUPABASE_URL, key: secret || env.SUPABASE_SERVICE_ROLE_KEY, legacy: !secret });
var api;
var until = 0;
Deno.serve(async (req) => {
  if (Date.now() > until) {
    try {
      const rows = await sql`select name, value from admissions.settings`;
      api = makeApi(store, Object.fromEntries(rows.map((r) => [r.name, r.value])));
      until = Date.now() + 6e4;
    } catch (e) {
      console.error("settings not read", e?.message);
      if (!api) return new Response("", { status: 503 });
    }
  }
  return api(req);
});
