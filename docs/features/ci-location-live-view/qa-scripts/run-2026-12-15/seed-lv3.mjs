// QA seed / synthetic CI save for ci-location-live-view. LOCAL EMULATORS ONLY (127.0.0.1). Synthetic data only.
// Modes:
//   seed                      -> ensure QA staff account, association QACI, vendors LV Echo (verified on site + photo)
//                                and LV Foxtrot (no pin). Writes qa-lv-vendors.json in the scratchpad.
//   move <id> <lat> <lng> <hex>  -> synthetic setVerifiedLocation (CI save) with a new storefront photo of colour <hex>
//   get <id>                  -> print businessAddress / businessLocation / locationVerification (no photoPath)
//   issue-pin                 -> AC6-style probe: issueVendor with a pin (expected: refused)
//   update-addr <id>          -> AC8-style probe: updateVendor with a different address (expected: refused)
// Never prints the password.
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
const S = '/private/tmp/claude-502/s/300695753205/scratchpad';
const CREDS = `${S}/qa-creds.json`;
const OUT = `${S}/qa3/qa-lv-vendors.json`;
const SUF = process.env.QA_SUFFIX || Math.random().toString(36).slice(2,6).toUpperCase();
const EMAIL = 'qa-ci-staff@citypass.test';
const owner = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

async function j(url, opts = {}) {
  if (!url.startsWith(`http://${HOST}:`)) throw new Error('refusing non-local url');
  const r = await fetch(url, opts);
  const t = await r.text();
  let body; try { body = JSON.parse(t); } catch { body = t; }
  if (!r.ok) throw new Error(`${r.status} ${url.split('?')[0]}: ${t.slice(0, 300)}`);
  return body;
}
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
  }
  const q = await j(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:lookup`, {
    method: 'POST', headers: owner, body: JSON.stringify({ email: [creds.email] }),
  });
  if (!q.users?.length) {
    const body = { email: creds.email, password: creds.password, displayName: 'QA Inspector' };
    if (creds.uid) body.localId = creds.uid;
    const r = await j(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts`, { method: 'POST', headers: owner, body: JSON.stringify(body) });
    creds.uid = r.localId;
    writeFileSync(CREDS, JSON.stringify(creds));
    console.log('auth user re-created (emulator)');
  } else {
    creds.uid = q.users[0].localId;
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
async function call(name, token, data, { allowError = false } = {}) {
  const r = await fetch(`${FN}/${name}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data }),
  });
  const body = await r.json();
  if (body.error && !allowError) throw new Error(`${name}: ${JSON.stringify(body.error)}`);
  return body.error ? { error: body.error } : body.result;
}
const getDoc = (path) => j(`${FS}/${path}`, { headers: owner });
const str = (f) => f?.stringValue ?? (f && 'nullValue' in f ? null : undefined);

function input(name, n) {
  const exp = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
  return {
    fullName: name, associationCode: 'QACI', businessType: 'Dry goods', businessAddress: `QA Live Street ${n}`,
    contactNumber: '0917 000 6001', sex: 'F', birthDate: null, civilStatus: null, birthPlace: null,
    residentialAddress: null, registeredBarangay: null, expiryDate: exp, photoUri: null,
  };
}
async function storefrontJpeg(hex, label) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900">
    <rect width="1200" height="900" fill="#${hex}"/><rect x="150" y="250" width="900" height="600" fill="#d9a066"/>
    <rect x="150" y="200" width="900" height="110" fill="#1f4e79"/>
    <text x="600" y="280" font-size="64" text-anchor="middle" fill="#fff" font-family="Helvetica">${label}</text>
    <rect x="480" y="520" width="240" height="330" fill="#5d4037"/></svg>`;
  return (await sharp(Buffer.from(svg)).jpeg({ quality: 70 }).toBuffer()).toString('base64');
}
async function summary(id) {
  const f = (await getDoc(`vendors/${id}`)).fields;
  const lv = f.locationVerification?.mapValue?.fields;
  return {
    businessAddress: str(f.businessAddress), businessLocation: str(f.businessLocation),
    verification: lv ? { method: str(lv.method), at: lv.at?.timestampValue, accuracyM: lv.accuracyM?.doubleValue ?? lv.accuracyM?.integerValue, hasPhoto: !!str(lv.photoPath) } : null,
    updatedAt: f.updatedAt?.timestampValue,
  };
}
async function ciSave(tok, id, lat, lng, hex, label) {
  const f = (await getDoc(`vendors/${id}`)).fields;
  return call('setVerifiedLocation', tok, {
    token: str(f.qrToken), lat, lng, accuracyM: 9,
    storePhoto: { contentType: 'image/jpeg', data: await storefrontJpeg(hex, label) },
    expectedLocation: str(f.businessLocation) ?? null,
  });
}

const [mode = 'seed', ...args] = process.argv.slice(2);
const creds = await ensureUser();
const tok = await idToken(creds);
if (mode === 'seed') {
  await j(`${FS}/associations/QACI`, { method: 'PATCH', headers: owner, body: JSON.stringify(fsDoc({ code: 'QACI', name: 'QA CI TEST ASSOCIATION', createdAt: new Date() })) });
  const e = await call('issueVendor', tok, input(`QA LV Vendor Echo ${SUF}`, 1));
  const f = await call('issueVendor', tok, input(`QA LV Vendor Foxtrot ${SUF}`, 2));
  const saved = await ciSave(tok, e.id, 10.2961784, 123.9038501, '8fb8de', 'QA STORE ONE');
  console.log('issued', e.id, f.id, 'ci save', JSON.stringify(saved.verification ?? saved).slice(0, 200));
  writeFileSync(OUT, JSON.stringify({ echo: e.id, foxtrot: f.id }));
} else if (mode === 'move') {
  const [id, lat, lng, hex = 'e8b04a', label = 'QA STORE MOVED'] = args;
  const r = await ciSave(tok, id, Number(lat), Number(lng), hex, label);
  console.log('ci save', id, new Date().toISOString(), JSON.stringify(r.verification ?? r).slice(0, 200));
} else if (mode === 'issue') {
  const r = await call('issueVendor', tok, input(`${args[0]} ${SUF}`, Number(args[1] || 5)));
  console.log('issued', r.id, `${args[0]} ${SUF}`);
} else if (mode === 'get') {
  console.log(JSON.stringify(await summary(args[0])));
} else if (mode === 'issue-pin') {
  const r = await call('issueVendor', tok, { ...input('QA LV Vendor Pin Probe', 9), businessLocation: '10.293400,123.901200' }, { allowError: true });
  console.log(JSON.stringify(r).slice(0, 400));
} else if (mode === 'update-addr') {
  const r = await call('updateVendor', tok, { id: args[0], patch: { businessAddress: 'QA Changed Street 99' } }, { allowError: true });
  console.log(JSON.stringify(r).slice(0, 400));
}
