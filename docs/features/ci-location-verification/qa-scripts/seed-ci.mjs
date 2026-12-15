// QA seed for ci-location-verification. LOCAL EMULATORS ONLY (127.0.0.1). Synthetic data only.
// Creates: a QA staff account (officer + inspector), association QACI, three synthetic vendors
// (no pin / portal pin / verified on site via setVerifiedLocation). Prints vendor ids + creds file.
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
const require = createRequire('/Users/fullscale/Desktop/cp-agents/citypass-backend/functions/package.json');
const sharp = require('sharp');

const PROJECT = 'citypass-29c3b';
const HOST = '127.0.0.1';
const AUTH = `http://${HOST}:9099`;
const FS = `http://${HOST}:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const FN = `http://${HOST}:5001/${PROJECT}/asia-southeast1`;
const CREDS = '/private/tmp/claude-502/s/300695753205/scratchpad/qa-creds.json';
const EMAIL = 'qa-ci-staff@citypass.test';

async function j(url, opts = {}) {
  if (!url.startsWith(`http://${HOST}:`)) throw new Error('refusing non-local url');
  const r = await fetch(url, opts);
  const t = await r.text();
  let body; try { body = JSON.parse(t); } catch { body = t; }
  if (!r.ok) throw new Error(`${r.status} ${url}: ${t.slice(0, 400)}`);
  return body;
}
const owner = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

function fsValue(v) {
  if (v === null) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(fsValue) } };
  if (typeof v === 'object') return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fsValue(x)])) } };
  return { stringValue: String(v) };
}
const fsDoc = (o) => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fsValue(v)])) });

async function ensureUser() {
  let creds = existsSync(CREDS) ? JSON.parse(readFileSync(CREDS, 'utf8')) : null;
  if (!creds) {
    creds = { email: EMAIL, password: 'Qa-' + randomBytes(9).toString('base64url') };
    const r = await j(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: creds.email, password: creds.password, displayName: 'QA Inspector', returnSecureToken: true }),
    });
    creds.uid = r.localId;
    writeFileSync(CREDS, JSON.stringify(creds));
  }
  const roles = ['officer', 'inspector', 'admin', 'superAdmin', 'ciLocation'];
  await j(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
    method: 'POST', headers: owner,
    body: JSON.stringify({ localId: creds.uid, customAttributes: JSON.stringify(Object.fromEntries(roles.map((r) => [r, true]))) }),
  });
  await j(`${FS}/officers/${creds.uid}`, {
    method: 'PATCH', headers: owner,
    body: JSON.stringify(fsDoc({ name: 'QA Inspector', email: creds.email, desk: 'QA Desk', deskPrinter: 'Fargo DTC1250e', active: true, roles, createdAt: new Date() })),
  });
  return creds;
}

async function idToken(creds) {
  const r = await j(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: creds.email, password: creds.password, returnSecureToken: true }),
  });
  return r.idToken;
}

async function call(name, token, data) {
  const r = await fetch(`${FN}/${name}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data }),
  });
  const body = await r.json();
  if (body.error) throw new Error(`${name}: ${JSON.stringify(body.error)}`);
  return body.result;
}

async function getDoc(path) { return j(`${FS}/${path}`, { headers: owner }); }

function input(n, patch = {}) {
  const exp = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
  return {
    fullName: `QA CI Vendor ${["", "Alpha", "Bravo", "Charlie"][n]}`, associationCode: 'QACI', businessType: 'Dry goods',
    businessAddress: `QA Test Street ${n}`, contactNumber: '0917 000 5001', sex: 'F', birthDate: null,
    civilStatus: null, birthPlace: null, residentialAddress: null, registeredBarangay: null,
    expiryDate: exp, photoUri: null, ...patch,
  };
}

async function storefrontJpeg() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900">
    <rect width="1200" height="900" fill="#8fb8de"/><rect x="150" y="250" width="900" height="600" fill="#d9a066"/>
    <rect x="150" y="200" width="900" height="110" fill="#c0392b"/>
    <text x="600" y="280" font-size="72" text-anchor="middle" fill="#fff" font-family="Helvetica">QA TEST STORE</text>
    <rect x="480" y="520" width="240" height="330" fill="#5d4037"/></svg>`;
  return (await sharp(Buffer.from(svg)).jpeg({ quality: 70 }).toBuffer()).toString('base64');
}

const mode = process.argv[2] ?? 'seed';
const creds = await ensureUser();
const tok = await idToken(creds);
if (mode === 'token') { console.log(tok); process.exit(0); }
if (mode === 'delta') {
  const d = await call('issueVendor', tok, input(1, { fullName: 'QA CI Vendor Delta', businessLocation: '10.310000,123.890000' }));
  const dq = (await getDoc(`vendors/${d.id}`)).fields.qrToken.stringValue;
  const sv = await call('setVerifiedLocation', tok, { token: dq, lat: 10.3105, lng: 123.8905, accuracyM: 8, storePhoto: { contentType: 'image/jpeg', data: await storefrontJpeg() }, expectedLocation: '10.310000,123.890000' });
  console.log('delta', d.id, JSON.stringify(sv.verification));
  const v = JSON.parse(readFileSync('/private/tmp/claude-502/s/300695753205/scratchpad/qa-vendors.json','utf8')); v.delta = d.id;
  writeFileSync('/private/tmp/claude-502/s/300695753205/scratchpad/qa-vendors.json', JSON.stringify(v));
  process.exit(0);
}

await j(`${FS}/associations/QACI`, { method: 'PATCH', headers: owner, body: JSON.stringify(fsDoc({ code: 'QACI', name: 'QA CI TEST ASSOCIATION', createdAt: new Date() })) });

const a = await call('issueVendor', tok, input(1));
const b = await call('issueVendor', tok, input(2, { businessLocation: '10.293400,123.901200' }));
const c = await call('issueVendor', tok, input(3, { businessLocation: '10.300000,123.900000' }));
console.log('issued', a.id, b.id, c.id);

const cDoc = await getDoc(`vendors/${c.id}`);
const qr = cDoc.fields.qrToken?.stringValue;
const look = await call('getVendorLocation', tok, { token: qr });
console.log('lookup C', JSON.stringify(look));
const saved = await call('setVerifiedLocation', tok, {
  token: qr, lat: 10.2961784, lng: 123.9038501, accuracyM: 12.4,
  storePhoto: { contentType: 'image/jpeg', data: await storefrontJpeg() },
  expectedLocation: '10.300000,123.900000',
});
console.log('saved C', JSON.stringify(saved));
writeFileSync('/private/tmp/claude-502/s/300695753205/scratchpad/qa-vendors.json', JSON.stringify({ none: a.id, portal: b.id, onSite: c.id, names: [a.fullName, b.fullName, c.fullName] }));
