// Stand-in for Netlify Blobs, with the same conditional writes.
export function mem() { const m = new Map(); let n = 0;
  const conv = (v, t) => t === 'json' ? JSON.parse(Buffer.from(v).toString()) : t === 'arrayBuffer' ? new Uint8Array(v).buffer : Buffer.from(v).toString();
  const s = { m, async get(k, { type } = {}) { return m.has(k) ? conv(m.get(k).v, type) : null; }, async getWithMetadata(k, { type } = {}) { const e = m.get(k); return e ? { data: conv(e.v, type), etag: e.etag, metadata: {} } : null; },
    async set(k, v, o = {}) { const e = m.get(k); if (o.onlyIfNew && e || o.onlyIfMatch && e?.etag !== o.onlyIfMatch) return { modified: false }; m.set(k, { v: Buffer.from(v), etag: 'e' + ++n }); return { modified: true }; },
    async setJSON(k, v, o) { return s.set(k, JSON.stringify(v), o); }, async delete(k) { m.delete(k); }, async list({ prefix }) { return { blobs: [...m.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })) }; } }; return s; }
export const env = { SESSION_SECRET: 'x'.repeat(40), SETUP_CODE: 'setup-code-123', STAFF_NUMBERS: '9000000009' };
