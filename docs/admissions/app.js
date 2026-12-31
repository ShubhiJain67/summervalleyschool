import { PARTS, DOCS, ALL, LEN, STATUS, OPEN, iso, clean, problem, errors, needed, missing } from './shared.js';
import { API } from './config.js';
// Aadhaar numbers carry a check digit (Verhoeff). A failure is a gentle hint, not a block.
const D=[[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]],
P=[[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
const checksum=s=>[...s].reverse().reduce((c,n,i)=>D[c][P[i%8][+n]],0)===0;
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const nice = s => /^\d{4}-\d\d-\d\d$/.test(s || '') ? s.split('-').reverse().join('/') : s || '';
const when = t => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const list = a => '<ul>' + a.map(x => `<li>${esc(x)}</li>`).join('') + '</ul>';
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
let me = { role: null }, A = null, dirty = false, asked = false, busy = false, apps = [], q = '', flt = '', shown = false, view = '';
const main = h => { $('main').innerHTML = h; scrollTo(0, 0); };
const office = () => me.role === 'staff';

// The sign-in lasts until this tab is closed.
const KEY = 'svs-admissions'; let pass = ''; try { pass = sessionStorage.getItem(KEY) || ''; } catch {}
const keep = p => { pass = p; try { p ? sessionStorage.setItem(KEY, p) : sessionStorage.removeItem(KEY); } catch {} };
async function api(method, path, body, file) {
  if (!API) throw { message: 'This form is not open yet.' };
  let r; try { r = await fetch(`${API}/${path}${path.includes('?') ? '&' : '?'}forceFunctionRegion=ap-south-1`, { // handled in Mumbai, where the data is
     method, headers: { ...(pass ? { authorization: 'Bearer ' + pass } : {}), ...(body && !(body instanceof Blob) ? { 'content-type': 'application/json' } : {}) }, body: body instanceof Blob ? body : body ? JSON.stringify(body) : undefined }); }
  catch { throw { message: 'No internet connection. Please try again.' }; }
  if (file && r.ok) return r.blob();
  let d = {}; try { d = await r.json(); } catch { if (r.ok) throw { message: 'Please try again.' }; }
  if (r.ok) return d;
  throw { status: r.status, errors: d.errors, message: d.error || (r.status === 429 ? 'Too many tries. Please wait a minute.' : 'Something went wrong. Please try again.') };
}
const invite = () => /^#i=([A-Za-z0-9_-]{22})$/.exec(location.hash)?.[1];
const input = (id, label, o = {}) => `<div class="f"><label for="${id}">${label}${o.hint ? `<span class="hint">${o.hint}</span>` : ''}</label><input id="${id}" name="${id}" type="${o.type || 'text'}" ${o.num ? 'inputmode="numeric"' : ''} autocomplete="${o.ac || 'off'}" value="${esc(o.value || '')}"></div>`;
const small = (id, title, intro, fields, button) => `<form class="narrow" id="${id}" novalidate><h2>${title}</h2><p class="mt mb">${intro}</p>${fields}<div class="err mt" id="ferr" role="alert"></div><p class="mt"><button class="main">${button}</button></p></form>`;

function head() {
  $('signed').innerHTML = me.role ? `<span>${office() ? 'Signed in as ' + esc(me.name) : 'Signed in with ' + esc(me.mobile || '')}</span><button type="button" data-do="out">Sign out</button>` : '';
}
async function start() {
  try { me = await api('GET', 'me'); } catch (e) { main(`<div class="box bad"><p>${esc(e.message)}</p></div><button type="button" data-do="reload">Try again</button>`); return; }
  const i = invite(); if (me.role === 'parent' && i && me.app !== i) me = { role: null };
  head();
  if (office()) return i ? openOne(i) : showList();
  if (me.role === 'parent') return openForm(me.app);
  if (location.hash === '#setup') return main(small('setup', 'Set up your staff sign-in', 'Do this once, on your own phone.', input('name', 'Your name', { ac: 'name' }) + input('mobile', 'Mobile number', { num: 1, type: 'tel', ac: 'username' }) + input('code', 'Setup code') + input('password', 'Choose a password', { type: 'password', ac: 'new-password', hint: 'At least 10 characters' }), 'Set up'));
  if (i) return main(small('parent', 'Open your admission form', 'Use the mobile number you gave to the school, and the 6-digit code they sent you.', input('mobile', 'Mobile number', { num: 1, type: 'tel', ac: 'tel-national' }) + input('code', '6-digit code', { num: 1 }), 'Open the form'));
  main(small('login', 'Staff sign-in', 'Parents, please open the link that the school sent to your phone.', input('mobile', 'Mobile number', { num: 1, type: 'tel', ac: 'username' }) + input('password', 'Password', { type: 'password', ac: 'current-password' }), 'Sign in'));
}
function lost(e) { if (e.status === 401 && me.role) { keep(''); forget(); me = { role: null }; head(); start().then(() => { if ($('ferr')) $('ferr').textContent = 'Please sign in again.'; }); return true; } }

/* ---------- the form ---------- */
async function openForm(id) {
  try { A = await api('GET', 'apps/' + id); } catch (e) { return lost(e) || main(`<div class="box bad"><p>${esc(e.message)}</p></div>`); }
  if (!office() && A.status !== STATUS[0] && A.status !== 'Waiting for parent') return done();
  drawForm();
}
function field(x) {
  const v = A.f[x.id] || (x.id === 'student-name' && A.status === STATUS[0] ? A.child : ''), h = x.hint ? `<span class="hint">${x.hint}</span>` : '', e = `<div class="err" id="${x.id}-err"></div>`, a = `id="${x.id}" aria-describedby="${x.id}-err"`;
  if (v && !A.f[x.id]) A.f[x.id] = v;
  const opt = x.req ? '' : ' <span class="hint inline">(if available)</span>'; let c;
  if (x.type === 'pick') return `<div class="f" id="${x.id}-f"><fieldset id="${x.id}" aria-describedby="${x.id}-err"><legend>${x.label}</legend><div class="pick">${x.opts.map((o, i) => `<label><input type="radio" name="${x.id}" id="${x.id}-${i}" value="${o}" ${v === o ? 'checked' : ''}>${o}</label>`).join('')}</div></fieldset>${e}</div>`;
  if (x.type === 'select') c = `<select ${a}><option value="">Choose</option>${x.opts.map(o => `<option ${v === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  else if (x.type === 'area') c = `<textarea ${a}>${esc(v)}</textarea>`;
  else c = `<input ${a} type="${{ date: 'date', email: 'email', mobile: 'tel' }[x.type] || 'text'}" ${LEN[x.type] ? 'inputmode="numeric"' : ''} ${x.type === 'date' ? `max="${iso()}"` : ''} ${x.type === 'pan' ? 'autocapitalize="characters" maxlength="10"' : ''} autocomplete="off" value="${esc(v)}">`;
  return `<div class="f${x.wide ? ' wide' : ''}" id="${x.id}-f"><label for="${x.id}">${x.label}${opt}${h}</label>${c}${e}</div>`;
}
function drawForm() {
  view = 'form'; dirty = asked = false; const sub = A.status !== STATUS[0];
  main(`<div class="cols"><aside><ol>${PARTS.map(p => `<li><a href="#s-${p.id}" data-go="s-${p.id}"><span>${p.n}. ${p.t}</span><b id="c-${p.id}"></b></a></li>`).join('')}</ol></aside><form id="form" novalidate>
<div class="box"><p>${office() ? `Filling in ${esc(A.ref)} for the parent.` : `Application number <b>${esc(A.ref)}</b>`}${sub ? '' : ' Documents are saved as soon as you attach them. For the answers, press Save and finish later, or Submit.'}</p>${A.status === 'Waiting for parent' && !office() ? '<p class="mt"><b>The school needs a change or a document from you.</b> Please correct the form and submit it again.</p>' : ''}${office() ? '<p class="mt"><button type="button" class="link" data-do="one">Back to the application</button></p>' : ''}${!sub ? '<p><button type="button" class="link" data-do="sample">Fill with made-up details to test</button></p>' : ''}</div>
${PARTS.map(p => `<section class="part" id="s-${p.id}"><h2>${p.n}. ${p.t}</h2>${p.p ? `<p>${p.p}</p>` : ''}${p.id === 'docs' ? '<div class="docs" id="docs"></div>' : ''}${p.id === 'decl' ? `<blockquote>I hereby declare that all the details filled above are correct as per the documents attached. I understand that in case of any error / mismatch, the admission may be cancelled.</blockquote>${office() ? '<p>Read this to the parent, and enter their name only if they agree.</p>' : ''}` : ''}${p.f.length ? `<div class="grid">${ALL.filter(x => x.part === p).map(field).join('')}</div>` : ''}</section>`).join('')}
<div id="msg" tabindex="-1" aria-live="polite"></div><div class="savebar"><button class="main" id="submit">Submit</button>${sub ? '' : '<button type="button" data-do="draft">Save and finish later</button>'}<span id="saved" role="status"></span></div></form></div>`);
  drawDocs(); counts();
}
// Documents need the sign-in, so they are fetched and then shown from this page's memory.
const seen = new Map(), forget = () => { seen.forEach(p => p.then(u => URL.revokeObjectURL(u), () => {})); seen.clear(); };
function docUrl(k, d) { if (!seen.has(d.id)) { const p = api('GET', `apps/${A.id}/docs/${k}`, null, true).then(b => URL.createObjectURL(new Blob([b], { type: d.type }))); seen.set(d.id, p); p.catch(() => seen.delete(d.id)); } return seen.get(d.id); }
const thumb = (k, d) => !d ? '' : /^image\//.test(d.type) ? `<img alt="" data-img="${k}">` : 'PDF';
const pictures = () => document.querySelectorAll('[data-img]').forEach(i => { const k = i.dataset.img; docUrl(k, A.docs[k]).then(u => { i.src = u; }, () => {}); });
function drawDocs() {
  const need = needed(A.f);
  $('docs').innerHTML = DOCS.map(([k, l]) => { const d = A.docs[k]; return `<div class="doc"><div class="thumb">${thumb(k, d)}</div><div><span class="lab" id="dl-${k}">${l}${k === 'caste' ? ' <span class="hint inline">(if applicable)</span>' : ''}</span><span class="hint" id="dh-${k}" role="status">${d ? esc(d.name) + ', ' + kb(d.size) + ', saved' : need.includes(k) ? 'Not attached yet' : 'Not needed for the details above'}</span><div class="err" id="de-${k}"></div></div><div class="act row"><span><input type="file" id="file-${k}" data-doc="${k}" accept="image/jpeg,image/png,application/pdf" aria-labelledby="dl-${k}"><label class="btn" for="file-${k}">${d ? 'Replace' : 'Attach'}</label></span>${d ? `<button type="button" class="link" data-rm="${k}" aria-label="Remove ${esc(l)}">Remove</button>` : ''}</div></div>`; }).join(''); pictures();
}
function counts() { for (const p of PARTS) { const el = $('c-' + p.id), n = needed(A.f), fs = ALL.filter(x => x.part === p); el.textContent = p.id === 'docs' ? n.filter(k => A.docs[k]).length + ' of ' + n.length : fs.filter(x => A.f[x.id]).length + ' of ' + fs.length; } }
function mark(id, m) { const f = $(id + '-f'); if (!f) return; f.classList.toggle('bad', !!m); $(id + '-err').textContent = m; m ? $(id).setAttribute('aria-invalid', 'true') : $(id).removeAttribute('aria-invalid'); }
function say(h, bad) { $('msg').innerHTML = h ? `<div class="box mt${bad ? ' bad' : ''}">${h}</div>` : ''; if (h) $('msg').focus(); }
async function shrink(file) {
  if (file.type === 'application/pdf') return file; const u = URL.createObjectURL(file);
  try { const im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight)); if (k === 1 && file.size < 6e5) return file;
    const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); return b && b.size < file.size ? b : file;
  } finally { URL.revokeObjectURL(u); }
}
async function attach(k, file) {
  const own = A, bad = m => { if ($('de-' + k)) { drawDocs(); $('de-' + k).textContent = m; } };
  if (!/^(image\/(jpeg|png)|application\/pdf)$/.test(file.type)) return bad('Use a JPG, PNG or PDF file.');
  $('dh-' + k).textContent = 'Sending…'; $('de-' + k).textContent = ''; let b;
  try { b = await shrink(file); } catch { return bad('This picture could not be opened. Try another one.'); }
  if (b.size > 4194304) return bad('This file is over 4 MB. Try a smaller scan, or a photo of the document.');
  try { const r = await api('PUT', `apps/${own.id}/docs/${k}?name=${encodeURIComponent(file.name)}`, b); own.docs = r.docs; asked = false; if (own === A && $('docs')) { drawDocs(); counts(); } }
  catch (e) { if (!lost(e)) bad(e.message + ' The document was not saved.'); }
}
async function save(submit) {
  if (busy) return; const own = A;
  if (submit) {
    ALL.forEach(x => mark(x.id, '')); const er = errors(A.f);
    if (er.length) { er.forEach(([i, , m]) => mark(i, m)); asked = false; return say(`<h3>Please check ${er.length === 1 ? 'one answer' : er.length + ' answers'}</h3><ul>${er.map(([i, l, m]) => `<li><a href="#${i}" data-go="${i}">${esc(l)}</a>: ${esc(m)}</li>`).join('')}</ul>`, 1); }
    const m = missing(A);
    if (!asked && (m.docs.length || m.fields.length)) { asked = true; return say(`<h3>Some things are still missing</h3><p>You can submit now and give these to the school later.</p>${m.docs.length ? '<p class="mt"><b>Documents</b></p>' + list(m.docs) : ''}${m.fields.length ? '<p class="mt"><b>Details</b></p>' + list(m.fields) : ''}<div class="row"><button type="button" class="main" data-do="anyway">Submit without these</button><button type="button" data-do="goback">Go back and add them</button></div>`); }
  }
  busy = true; const b = $('submit'); b.disabled = true; $('saved').textContent = submit ? 'Submitting…' : 'Saving…';
  try { const r = await api('PUT', 'apps/' + own.id, { f: own.f, submit }); if (own !== A) return; A = r; dirty = false; if (submit) return office() ? openOne(A.id) : done(); $('saved').textContent = 'Saved. You can open the same link later to continue.'; }
  catch (e) { if (own !== A || lost(e)) return; $('saved').textContent = ''; say(`<h3>This was not ${submit ? 'submitted' : 'saved'}</h3><p>${esc(e.message)} Your answers are still here.</p>`, 1); }
  finally { busy = false; b.disabled = false; }
}
function done() {
  view = 'done'; const m = missing(A), all = [...m.docs, ...m.fields], open = OPEN.includes(A.status);
  main(`<h2>${{ 'Submitted': 'Form submitted to the school', 'Verified': 'The school has checked your form', 'Admitted': 'Admission confirmed by the school', 'Not admitted': 'The school could not offer admission' }[A.status] || 'Your admission form'}</h2><p class="ref">${esc(A.ref)}</p><p>Please note this application number. It is for ${esc(A.f['student-name'])}, ${esc(A.f['student-class'])}.</p>${all.length && open ? `<div class="box mt2"><h3>Still to give to the school</h3>${list(all)}</div>` : ''}${open ? '<p class="mt2"><button type="button" data-do="change">Change the form or add documents</button></p>' : '<p class="mt2">To change anything now, please contact the school office.</p>'}`);
}

/* ---------- staff ---------- */
async function showList() {
  view = 'list'; A = null; if (location.hash) history.replaceState(null, '', location.pathname);
  main(`<div class="row spread"><h2>Applications</h2><button type="button" class="main" data-do="new">New parent</button></div><div id="newbox"></div><div class="tools"><div><label for="q">Search</label><input id="q" type="search" placeholder="Name, mobile, class or number" value="${esc(q)}"></div><div><label for="flt">Status</label><select id="flt"><option value="">All</option>${STATUS.map(s => `<option ${flt === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div><button type="button" data-do="refresh">Refresh</button></div><div id="rows"><p>Loading…</p></div>`);
  try { apps = await api('GET', 'apps'); if (view === 'list') rows(); } catch (e) { if (!lost(e) && $('rows')) $('rows').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
function rows() {
  const t = q.trim().toLowerCase(), r = apps.filter(a => (!flt || a.status === flt) && (!t || [a.ref, a.child, a.cls, a.mobile, a.father, a.mother].join(' ').toLowerCase().includes(t)));
  $('rows').innerHTML = !apps.length ? '<div class="box"><h3>No applications yet</h3><p>Press New parent to make a form and a link to send.</p></div>' : !r.length ? '<p>No application matches this search.</p>' : `<p class="hint">${r.length} of ${apps.length}</p>` + r.map(a => `<button type="button" class="app" data-open="${esc(a.id)}"><span><b>${esc(a.child)}</b><small>${a.cls ? esc(a.cls) + ', ' : ''}${esc(a.ref)}</small></span><span><small>${esc(a.mobile)}</small><small>${a.submitted ? 'Submitted ' + esc(when(a.submitted)) : 'Made ' + esc(when(a.created))}</small></span><span class="${a.submitted && a.missing ? 'miss' : ''}">${!a.submitted ? '' : a.missing ? a.missing + (a.missing === 1 ? ' document' : ' documents') + ' missing' : 'All documents attached'}</span><span class="tag">${esc(a.status)}</span></button>`).join('');
}
function linkBox(r) {
  const link = `${location.origin}${location.pathname}#i=${r.id}`, text = `Dear parent,\n\nPlease fill in the Summer Valley School admission form for ${r.child}:\n${link}\n\nSign in with your mobile number ending ${r.mobile.slice(-4)} and this code: ${r.code}\n\nPlease do not share this message.`;
  return `<div class="box mt"><h3>Send this to the parent</h3><p>Code for ${esc(r.child)}</p><p class="code">${esc(r.code)}</p><p class="mb">The code is shown only now. If it is lost, open the application and make a new one.</p><label for="wtext">Message</label><textarea id="wtext" readonly rows="9">${esc(text)}</textarea><div class="row mt"><a class="btn main" target="_blank" rel="noopener noreferrer" href="https://wa.me/91${esc(r.mobile)}?text=${esc(encodeURIComponent(text))}">Open in WhatsApp</a><button type="button" data-do="copy">Copy message</button><button type="button" data-open="${esc(r.id)}">Open the application</button></div></div>`;
}
const mask = (x, v) => !v ? '<span class="miss">Not given</span>' : x.type === 'aadhaar' ? (shown ? esc(v.replace(/(\d{4})(?=\d)/g, '$1 ')) : 'XXXX XXXX ' + esc(v.slice(-4))) : x.type === 'pan' ? (shown ? esc(v) : 'XXXXXX' + esc(v.slice(-4))) : x.type === 'date' ? esc(nice(v)) : esc(v);
async function openOne(id) { try { A = await api('GET', 'apps/' + id); shown = false; drawOne(); } catch (e) { if (!lost(e)) { await showList(); $('newbox').innerHTML = `<p class="err">${esc(e.message)}</p>`; } } }
function drawOne() {
  view = 'one'; const m = missing(A), sub = A.submitted;
  main(`<button type="button" class="link" data-do="list">Back to all applications</button><h2 class="mb">${esc(A.f['student-name'] || A.child)}</h2><p>${esc(A.ref)}, parent's number ${esc(A.mobile)}, ${sub ? 'submitted ' + esc(when(sub)) + (A.by === 'office' ? ' by the office' : ' by the parent') : 'not submitted yet'}</p>
<div class="two mt2"><div>${PARTS.map(p => p.id === 'docs' ? `<h3>6. Documents</h3><div class="docs">${DOCS.map(([k, l]) => { const d = A.docs[k]; return `<div class="doc">${d ? `<div class="thumb">${thumb(k, d)}</div>` : '<div class="thumb"></div>'}<div><span class="lab">${l}</span>${d ? `<span class="hint">${esc(d.name)}</span><button type="button" class="link" data-see="${k}" aria-label="Open ${esc(l)}">Open</button>` : m.docs.includes(l) ? '<span class="miss">Not attached</span>' : '<span class="hint">Not needed</span>'}</div></div>`; }).join('')}</div><p class="mt2"></p>` : `<h3>${p.n}. ${p.t}</h3><dl>${ALL.filter(x => x.part === p).map(x => `<div><dt>${x.label}</dt><dd>${p.id === 'prev' && !A.f[x.id] ? '<span class="hint">Blank</span>' : mask(x, A.f[x.id])}</dd></div>`).join('')}</dl>`).join('')}</div>
<div>${sub && (m.docs.length || m.fields.length) ? `<div class="box agent"><h3>Still missing</h3>${list([...m.docs, ...m.fields])}</div>` : ''}<div class="box"><label for="status">Status</label><select id="status">${STATUS.map(s => `<option ${A.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select><p class="hint mt">To let the parent correct a form, choose Waiting for parent. After Verified, they can no longer change it.</p><label for="note" class="mt">Office note<span class="hint">Parents can't see this</span></label><textarea id="note">${esc(A.note)}</textarea><div class="row mt"><button type="button" class="main" data-do="status">Save</button><span id="saved" role="status"></span></div></div>
<div class="row"><button type="button" data-do="reveal">${shown ? 'Hide' : 'Show'} Aadhaar and PAN</button><button type="button" data-do="fill">Fill in or change the form</button><button type="button" data-do="code">New code for parent</button><button type="button" class="warn" data-do="del">Delete</button></div><div id="extra"></div><h3 class="mt2">History</h3>${[...(A.log || [])].reverse().map(l => `<p class="mt">${esc(l.what)}<span class="hint">${esc(when(l.at))}</span></p>`).join('')}</div></div>`); pictures();
}

/* ---------- events ---------- */
async function madeUp() {
  const y = new Date().getFullYear() - 6, own = A;
  // These Aadhaar numbers fail the check digit on purpose, so they belong to nobody.
  Object.assign(A.f, { 'student-name': 'Aarav Sample Verma', 'student-dob': y + '-06-14', 'student-gender': 'Male', 'student-class': 'Class 1', 'student-blood': 'B+', 'student-aadhaar': '200000000001', 'student-religion': 'Hindu', 'student-category': 'OBC', 'prev-school': 'Little Steps Play School', 'prev-class': 'UKG', 'prev-tc': 'TC-0142', 'father-name': 'Rohit Sample Verma', 'father-job': 'Shop owner', 'father-mobile': '9000000001', 'father-email': 'rohit@example.com', 'father-aadhaar': '200000000002', 'father-pan': 'AAAPX0000A', 'mother-name': 'Neha Sample Verma', 'mother-job': 'Teacher', 'mother-mobile': '9000000002', 'mother-aadhaar': '200000000003', 'mother-pan': 'AAAPX0001A', 'addr-full': '12 Sample Lane, Near Clock Tower', 'addr-city': 'Dehradun', 'addr-pin': '248001', 'decl-name': 'Rohit Sample Verma', 'decl-date': iso() });
  drawForm(); dirty = true;
  const c = document.createElement('canvas'); c.width = 800; c.height = 500; const g = c.getContext('2d'); g.fillStyle = '#fff4d6'; g.fillRect(0, 0, 800, 500); g.fillStyle = '#1d2414'; g.font = '700 44px sans-serif'; g.fillText('SAMPLE, NOT A REAL DOCUMENT', 40, 260);
  const b = await new Promise(r => c.toBlob(r, 'image/png')); for (const k of ['birth', 'photo']) if (own === A && view === 'form') await attach(k, new File([b], `sample-${k}.png`, { type: 'image/png' }));
}
const acts = {
  out: async () => { keep(''); forget(); me = { role: null }; A = null; apps = []; dirty = false; history.replaceState(null, '', invite() ? location.hash : location.pathname); start(); },
  reload: start, list: showList, refresh: showList, one: () => { if (!dirty || busy) return openOne(A.id); say('<h3>Your changes are not saved</h3><div class="row mt"><button type="button" class="warn" data-do="leave">Leave without saving</button><button type="button" data-do="goback">Stay here</button></div>', 1); }, leave: () => { dirty = false; openOne(A.id); },
  draft: () => save(false), anyway: () => save(true), goback: () => { asked = false; say(''); }, change: drawForm, sample: madeUp,
  new: () => { $('newbox').innerHTML = `<div class="box mt">${small('newform', 'New parent', 'This makes an empty form with its own private link and code.', input('child', "Child's name") + input('mobile', "Parent's mobile number", { num: 1, type: 'tel' }), 'Make link and code')}</div>`; $('child').focus(); },
  copy: async b => { try { await navigator.clipboard.writeText($('wtext').value); b.textContent = 'Copied'; } catch { $('wtext').select(); b.textContent = 'Press copy on your keyboard'; } },
  reveal: () => { const s = $('status').value, n = $('note').value, y = scrollY; shown = !shown; drawOne(); $('status').value = s; $('note').value = n; scrollTo(0, y); },
  fill: drawForm,
  status: async b => { b.disabled = true; $('saved').textContent = 'Saving'; try { A = await api('POST', `apps/${A.id}/status`, { status: $('status').value, note: $('note').value }); const y = scrollY; drawOne(); scrollTo(0, y); $('saved').textContent = 'Saved'; } catch (e) { if (!lost(e)) { $('saved').textContent = e.message; b.disabled = false; } } },
  code: () => { $('extra').innerHTML = '<div class="box mt"><p>Make a new code? The old code stops working.</p><div class="row mt"><button type="button" class="main" data-do="codeyes">Make new code</button><button type="button" data-do="no">Cancel</button></div></div>'; },
  codeyes: async b => { b.disabled = true; try { $('extra').innerHTML = linkBox(await api('POST', `apps/${A.id}/code`)); } catch (e) { if (!lost(e)) $('extra').innerHTML = `<p class="err">${esc(e.message)}</p>`; } },
  del: () => { $('extra').innerHTML = '<div class="box bad mt"><p>Delete this application and its documents? This cannot be undone.</p><div class="row mt"><button type="button" class="warn" data-do="delyes">Yes, delete</button><button type="button" data-do="no">Keep it</button></div></div>'; },
  delyes: async b => { b.disabled = true; try { await api('DELETE', 'apps/' + A.id); showList(); } catch (e) { if (!lost(e)) $('extra').innerHTML = `<p class="err">${esc(e.message)}</p>`; } }, no: () => { $('extra').innerHTML = ''; }
};
document.addEventListener('click', async e => {
  const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); const el = $(g.dataset.go); el.scrollIntoView({ block: 'start' }); if (!/^s-/.test(g.dataset.go)) (el.matches('fieldset') ? el.querySelector('input') : el).focus({ preventScroll: true }); return; }
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.do) return acts[b.dataset.do](b); if (b.dataset.open) return openOne(b.dataset.open);
  if (b.dataset.see) { const k = b.dataset.see, w = window.open('', '_blank'); try { const u = await docUrl(k, A.docs[k]); if (w) w.location = u; } catch (x) { w?.close(); if (!lost(x)) b.textContent = 'Not opened. Try again'; } return; }
  if (b.dataset.rm) { const k = b.dataset.rm; b.disabled = true; try { A.docs = (await api('DELETE', `apps/${A.id}/docs/${k}`)).docs; drawDocs(); counts(); } catch (x) { if (!lost(x)) { b.disabled = false; $('de-' + k).textContent = x.message; } } }
});
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target; if (f.id === 'form') return save(true);
  const b = f.querySelector('button'), er = f.querySelector('#ferr'), v = Object.fromEntries([...f.querySelectorAll('input')].map(i => [i.id, i.value])); b.disabled = true; er.textContent = '';
  try {
    if (f.id === 'newform') { const r = await api('POST', 'apps', v); $('newbox').innerHTML = linkBox(r); api('GET', 'apps').then(a => { apps = a; if (view === 'list') rows(); }).catch(() => {}); return; }
    keep((await api('POST', f.id, f.id === 'parent' ? { ...v, id: invite() } : v)).pass); if (f.id === 'setup') history.replaceState(null, '', location.pathname); await start();
  } catch (x) { b.disabled = false; er.textContent = x.message; }
});
document.addEventListener('input', e => {
  const t = e.target; if (t.id === 'q') { q = t.value; return rows(); } if (t.id === 'flt') { flt = t.value; return rows(); }
  if (!t.closest('#form') || t.type === 'file') return; const x = ALL.find(x => x.id === (t.type === 'radio' ? t.name : t.id)); if (!x) return;
  dirty = true; asked = false; $('saved').textContent = ''; if ($('msg').textContent && $('msg').querySelector('[data-do=anyway]')) say('');
  const v = clean(x, t.value); if (v) A.f[x.id] = v; else delete A.f[x.id]; if ($(x.id + '-f').classList.contains('bad')) mark(x.id, problem(x, v));
  if (x.id === 'decl-name' && v && !A.f['decl-date']) A.f['decl-date'] = $('decl-date').value = iso();
  if (x.id === 'student-category' || x.id === 'prev-school') { clearTimeout(drawDocs.t); drawDocs.t = setTimeout(() => $('docs') && drawDocs(), 300); } counts();
});
document.addEventListener('change', e => {
  const t = e.target; if (t.dataset.doc) { if (t.files[0]) attach(t.dataset.doc, t.files[0]); return; }
  const x = ALL.find(x => x.id === t.id); if (!x || !t.closest('#form')) return; const v = A.f[x.id] || '';
  if (LEN[x.type] || x.type === 'pan') t.value = x.type === 'aadhaar' ? v.replace(/(\d{4})(?=\d)/g, '$1 ') : v;
  setTimeout(() => { if (!$(x.id) || (A?.f[x.id] || '') !== v || !v) return; mark(x.id, problem(x, v)); if (x.type === 'aadhaar' && /^\d{12}$/.test(v) && !checksum(v)) $(x.id + '-err').textContent = 'Please check this number again. One of the digits may be wrong.'; }, 250); // later, so the page does not shift under a tap on Submit
});
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
addEventListener('hashchange', () => { if (/^#(i=|setup)/.test(location.hash) && !dirty) start(); });
start();
