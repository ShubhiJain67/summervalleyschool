// The form itself: used by the page and checked again on the server.
export const CLASSES = ['Nursery', 'LKG', 'UKG', ...Array.from({ length: 12 }, (_, i) => 'Class ' + (i + 1))];
export const STATUS = ['Not submitted', 'Submitted', 'Waiting for parent', 'Verified', 'Admitted', 'Not admitted'];
export const OPEN = ['Not submitted', 'Submitted', 'Waiting for parent']; // a parent may still change these
// [key, label, type, required, hint, options, wide]
export const PARTS = [
  { n: 1, id: 'student', t: 'Student details', f: [
    ['name', "Student's full name", 'text', 1, 'As per birth certificate'], ['dob', 'Date of birth', 'date', 1],
    ['gender', 'Gender', 'pick', 1, '', ['Male', 'Female']], ['class', 'Class applying for', 'select', 1, '', CLASSES],
    ['blood', 'Blood group', 'select', 0, '', ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']], ['aadhaar', 'Aadhaar No. of student', 'aadhaar', 0, '12 digits'],
    ['religion', 'Religion', 'text', 0], ['category', 'Category', 'pick', 1, '', ['General', 'OBC', 'SC', 'ST']]] },
  { n: 2, id: 'prev', t: 'Previous school details', p: "Leave blank if this is the child's first school.", f: [
    ['school', 'Previous school name', 'text', 0, '', 0, 1], ['class', 'Previous class', 'text', 0], ['tc', 'TC number', 'text', 0]] },
  { n: 3, id: 'father', t: "Father's details", f: [
    ['name', "Father's full name", 'text', 0, 'As per Aadhaar'], ['job', 'Occupation', 'text', 0], ['mobile', 'Mobile No.', 'mobile', 0, '10 digits'], ['email', 'Email ID', 'email', 0],
    ['aadhaar', 'Aadhaar No.', 'aadhaar', 0, '12 digits'], ['pan', 'PAN No.', 'pan', 0, 'Like ABCPX1234Z']] },
  { n: 4, id: 'mother', t: "Mother's details", f: [
    ['name', "Mother's full name", 'text', 0, 'As per Aadhaar'], ['job', 'Occupation', 'text', 0], ['mobile', 'Mobile No.', 'mobile', 0, '10 digits', 0, 1],
    ['aadhaar', 'Aadhaar No.', 'aadhaar', 0, '12 digits'], ['pan', 'PAN No.', 'pan', 0, 'Like ABCPX1234Z']] },
  { n: 5, id: 'addr', t: 'Address details', f: [
    ['full', 'Full residential address', 'area', 1, '', 0, 1], ['city', 'City', 'text', 1], ['pin', 'PIN code', 'pin', 1, '6 digits']] },
  { n: 6, id: 'docs', t: 'Documents to be uploaded', p: 'For verification. Attach clear scanned copies or photos: JPG, PNG or PDF. A PDF can be up to 4 MB.', f: [] },
  { n: 7, id: 'decl', t: 'Declaration by parent', f: [['name', 'Parent name', 'text', 1], ['date', 'Date', 'date', 1]] }];
export const DOCS = [['birth', "Student's birth certificate"], ['tc', "Student's transfer certificate (TC)"], ['faadhaar', "Father's Aadhaar card"], ['fpan', "Father's PAN card"], ['maadhaar', "Mother's Aadhaar card"], ['mpan', "Mother's PAN card"], ['photo', "Student's passport size photo"], ['caste', 'Category certificate']];
export const ALL = PARTS.flatMap(p => p.f.map(([k, label, type, req, hint, opts, wide]) => ({ id: p.id + '-' + k, part: p, label, type, req, hint, opts, wide })));
export const LEN = { aadhaar: 12, mobile: 10, pin: 6 };
export const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function clean(x, v) {
  v = String(v ?? '').trim().slice(0, x.type === 'area' ? 600 : 150);
  if (LEN[x.type]) { v = v.replace(/\D/g, ''); if (x.type === 'mobile' && v.length > 10) v = v.replace(/^(91|0)/, ''); }
  if (x.type === 'pan') v = v.toUpperCase().replace(/\s/g, '');
  return v;
}
export function problem(x, v) {
  if (!v) return x.req ? (x.opts ? 'Choose one.' : 'Please fill this in.') : '';
  if (x.opts && !x.opts.includes(v)) return 'Choose one.';
  if (x.type === 'aadhaar' && !/^\d{12}$/.test(v)) return 'Aadhaar number has 12 digits.';
  if (x.type === 'pan' && !/^[A-Z]{5}\d{4}[A-Z]$/.test(v)) return 'PAN is 5 letters, 4 digits and 1 letter.';
  if (x.type === 'mobile' && !/^[6-9]\d{9}$/.test(v)) return 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.';
  if (x.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Check the email address.';
  if (x.type === 'pin' && !/^[1-9]\d{5}$/.test(v)) return 'PIN code has 6 digits.';
  // One day of grace, because the server's clock is not on Indian time.
  if (x.type === 'date' && (!/^\d{4}-\d\d-\d\d$/.test(v) || v > iso(new Date(Date.now() + 864e5)) || v < '1990-01-01')) return 'Check the date.';
  return '';
}
// Everything that stops a form from being submitted: [field id, label, message]
export function errors(f) {
  const r = ALL.map(x => [x.id, x.label, problem(x, f[x.id])]).filter(a => a[2]);
  for (const [p, n] of [['father', 'Father'], ['mother', 'Mother']]) if (f[p + '-mobile'] && !f[p + '-name']) r.push([p + '-name', n + "'s name", 'Enter the name that goes with this mobile number.']);
  if (!(f['father-name'] && f['father-mobile']) && !(f['mother-name'] && f['mother-mobile']) && !r.some(a => /^(father|mother)-/.test(a[0])))
    r.push([f['mother-name'] ? 'mother-mobile' : f['father-name'] ? 'father-mobile' : 'father-name', 'Parent contact', 'Enter the name and mobile number of at least one parent.']);
  return r;
}
export const needed = f => DOCS.filter(([k]) => k === 'tc' ? f['prev-school'] : k === 'caste' ? f['student-category'] && f['student-category'] !== 'General' : 1).map(d => d[0]);
// What the school may still need, though the form can be submitted without it.
export function missing(a) {
  const f = a.f || {}, n = [];
  for (const x of ALL) if (!x.req && !f[x.id] && x.part.id !== 'prev') n.push(x.part.id === 'student' ? x.label : x.part.t.split("'")[0] + "'s " + x.label.replace(/^\w+'s full /, ''));
  if (f['prev-school']) for (const k of ['prev-class', 'prev-tc']) if (!f[k]) n.push(ALL.find(x => x.id === k).label);
  return { fields: n, docs: DOCS.filter(([k]) => needed(f).includes(k) && !(a.docs || {})[k]).map(d => d[1]) };
}
