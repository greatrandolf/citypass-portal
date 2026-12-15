/**
 * inspector-reports-log AC18 (grep check): the portal never reads report photos from Storage. They
 * arrive only as data URIs from the officer-checked `getScanReportPhoto` callable.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(__dirname, '..', '..', '..');

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : filesUnder(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

const sources = [...filesUnder(join(ROOT, 'src')), ...filesUnder(join(ROOT, 'packages'))].filter((f) => !f.includes('__tests__'));
const reportFiles = sources.filter((f) => /reports?[.-]|Report(s|Detail)\//.test(relative(ROOT, f)));

describe('report photo privacy (AC18)', () => {
  it('finds the report code it checks', () => {
    const names = reportFiles.map((f) => relative(ROOT, f));
    expect(names).toEqual(expect.arrayContaining(['src/services/reports.firebase.ts', 'src/hooks/use-reports.ts']));
    expect(names.some((n) => n.startsWith('src/screens/vendors/ReportDetail/ReportPhoto/'))).toBe(true);
  });

  it('no portal code refers to the scan-reports Storage folder', () => {
    for (const file of sources) expect(readFileSync(file, 'utf8')).not.toMatch(/scan-reports/);
  });

  it('no report code uses Storage reads (getDownloadURL, getBlob, getBytes, firebase/storage)', () => {
    for (const file of reportFiles) {
      expect(readFileSync(file, 'utf8')).not.toMatch(/getDownloadURL|getBlob|getBytes|getStream|firebase\/storage/);
    }
  });

  it('no report code writes to localStorage or sessionStorage', () => {
    for (const file of reportFiles) expect(readFileSync(file, 'utf8')).not.toMatch(/\b(localStorage|sessionStorage)\s*[.[]/);
  });
});
