// ci-location-role AC39: getVendorLocation as qa-insp (expect permission-denied) and qa-ci (expect success). Local emulators only.
import { readFileSync } from 'node:fs';
const HOST = '127.0.0.1', P = 'citypass-29c3b';
const creds = JSON.parse(readFileSync('/private/tmp/claude-502/s/300695753205/scratchpad/qa3/citypass-qa-roles-creds.json', 'utf8'));
const vendorId = process.argv[2];
const doc = await (await fetch(`http://${HOST}:8080/v1/projects/${P}/databases/(default)/documents/vendors/${vendorId}`, { headers: { Authorization: 'Bearer owner' } })).json();
const token = doc.fields.qrToken.stringValue;
for (const email of ['qa-insp@example.test', 'qa-ci@example.test', 'qa-both@example.test', 'qa-officer@example.test', 'qa-super@example.test']) {
  const s = await (await fetch(`http://${HOST}:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: creds[email], returnSecureToken: true }) })).json();
  const r = await (await fetch(`http://${HOST}:5001/${P}/asia-southeast1/getVendorLocation`, { method: 'POST', headers: { Authorization: `Bearer ${s.idToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { token } }) })).json();
  console.log(email.padEnd(26), r.error ? `ERROR ${r.error.status} ${r.error.message}` : `OK keys=${Object.keys(r.result).join(',')} vendor=${r.result.vendor?.id ?? r.result.id ?? ''}`);
}
