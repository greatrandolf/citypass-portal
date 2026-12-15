// QA seed for ci-location-role. LOCAL EMULATORS ONLY (127.0.0.1 / localhost). Synthetic data only.
//
// Creates (or updates) one synthetic account per app-role case, with a generated password, the
// role claims and an active officers/{uid} doc, like createAccount would leave them:
//   qa-ci@example.test          ciLocation
//   qa-insp@example.test        inspector
//   qa-both@example.test        inspector + ciLocation
//   qa-officer@example.test     officer (portal only: refused by the app)
//   qa-ci-sweeper@example.test  ciLocation + streetSweeper
//   qa-super@example.test       expanded Super Admin (every role)
// Passwords are written to a creds file in the OS temp folder (never in the repo) and printed.
//
// Usage (emulators running: `npm run serve` in citypass-backend/functions):
//   node docs/features/ci-location-role/qa-scripts/seed-roles.mjs
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PROJECT = 'citypass-29c3b';
const HOST = process.env.CITYPASS_EMULATOR_HOST ?? '127.0.0.1';
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
if (!LOCAL_HOSTS.has(HOST)) throw new Error(`Refusing non-local host "${HOST}": this script only talks to the local emulators.`);
const AUTH = `http://${HOST}:9099`;
const FS = `http://${HOST}:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const CREDS = join(tmpdir(), 'citypass-qa-roles-creds.json');

/** The backend's ACCOUNT_ROLES order (citypass-backend/functions/src/lib/roles.ts). */
const ACCOUNT_ROLES = ['officer', 'inspector', 'streetSweeper', 'ccto', 'ciLocation', 'admin', 'superAdmin'];

const ACCOUNTS = [
  { email: 'qa-ci@example.test', name: 'QA CI Location', roles: ['ciLocation'] },
  { email: 'qa-insp@example.test', name: 'QA Inspector Only', roles: ['inspector'] },
  { email: 'qa-both@example.test', name: 'QA Inspector CI', roles: ['inspector', 'ciLocation'] },
  { email: 'qa-officer@example.test', name: 'QA Officer Only', roles: ['officer'] },
  { email: 'qa-ci-sweeper@example.test', name: 'QA CI Sweeper', roles: ['ciLocation', 'streetSweeper'] },
  { email: 'qa-super@example.test', name: 'QA Super Admin', roles: [...ACCOUNT_ROLES] },
];

async function j(url, opts = {}) {
  if (!url.startsWith(`http://${HOST}:`)) throw new Error('refusing non-local url');
  const r = await fetch(url, opts);
  const t = await r.text();
  let body;
  try {
    body = JSON.parse(t);
  } catch {
    body = t;
  }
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

async function findUid(email) {
  const r = await j(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:lookup`, {
    method: 'POST',
    headers: owner,
    body: JSON.stringify({ email: [email] }),
  });
  return r.users?.[0]?.localId ?? null;
}

async function seed(account, saved) {
  const password = saved[account.email] ?? `Qa-${randomBytes(9).toString('base64url')}9`;
  let uid = await findUid(account.email);
  if (!uid) {
    const r = await j(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts`, {
      method: 'POST',
      headers: owner,
      body: JSON.stringify({ email: account.email, password, displayName: account.name }),
    });
    uid = r.localId;
  } else {
    await j(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
      method: 'POST',
      headers: owner,
      body: JSON.stringify({ localId: uid, password, displayName: account.name }),
    });
  }
  const roles = ACCOUNT_ROLES.filter((r) => account.roles.includes(r));
  await j(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
    method: 'POST',
    headers: owner,
    body: JSON.stringify({ localId: uid, customAttributes: JSON.stringify(Object.fromEntries(roles.map((r) => [r, true]))) }),
  });
  await j(`${FS}/officers/${uid}`, {
    method: 'PATCH',
    headers: owner,
    body: JSON.stringify(
      fsDoc({
        name: account.name,
        email: account.email,
        desk: 'QA Desk',
        deskPrinter: 'Fargo DTC1250e',
        active: true,
        roles,
        createdVia: 'cli',
        createdAt: new Date(),
      }),
    ),
  });
  return { uid, password, roles };
}

const saved = existsSync(CREDS) ? JSON.parse(readFileSync(CREDS, 'utf8')) : {};
const out = {};
for (const account of ACCOUNTS) {
  const { uid, password, roles } = await seed(account, saved);
  out[account.email] = password;
  console.log(`${account.email.padEnd(28)} uid ${uid}  roles ${roles.join(', ')}`);
}
writeFileSync(CREDS, JSON.stringify(out, null, 2));
console.log(`Passwords: ${CREDS}`);
console.log('Phones and the app web build pick up new claims after the next sign-in.');
