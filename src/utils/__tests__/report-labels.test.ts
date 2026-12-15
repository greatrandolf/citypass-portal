/** inspector-reports-log AC11, AC15, AC16: labels, row accessibility, transitions and location text. */
import type { ReportSummary } from '@/services/reports';
import {
  fieldCheckText,
  formatLocation,
  investigationActions,
  mapsUrl,
  REPORT_STATUS_CONTENT,
  reportRowLabel,
  transitionText,
  vendorLine,
} from '@/utils/report-labels';

const base: ReportSummary = {
  scanId: 's1',
  scannedAt: '2026-12-08T02:42:00Z',
  reportedAt: '2026-12-08T02:44:00Z',
  status: 'tampered',
  checkedId: null,
  printedId: null,
  vendorName: 'Juan Test',
  reporter: { uid: 'u1', name: 'Ana Test' },
  notePreview: null,
  hasPhoto: true,
  hasLocation: false,
  investigationStatus: 'new',
};

describe('report labels', () => {
  it('mirror the Verifier labels, each with an icon', () => {
    expect(Object.fromEntries(Object.entries(REPORT_STATUS_CONTENT).map(([k, v]) => [k, v.label]))).toEqual({
      'not-registered': 'Not Found',
      tampered: 'Fake ID',
      'id-mismatch': 'Fake ID Card',
      mismatch: 'Mismatch',
      revoked: 'Revoked',
      // Portal-only: an automatic off-site report (off-site-vending-report).
      'off-site': 'Off-site',
    });
    for (const content of Object.values(REPORT_STATUS_CONTENT)) expect(content.icon).toBeTruthy();
  });

  it('vendor line: name, unknown vendor with the ID, or fake QR', () => {
    expect(vendorLine(base)).toBe('QR code owner: Juan Test');
    expect(vendorLine({ vendorName: null, checkedId: 'CEB-VND-2026-0999' })).toBe('Unknown vendor · CEB-VND-2026-0999');
    expect(vendorLine({ vendorName: null, checkedId: null })).toBe('Fake QR code');
  });

  it('row label has result, vendor, time, reporter and status', () => {
    expect(reportRowLabel(base)).toBe('Fake ID, QR code owner: Juan Test, 10:42 AM, reported by Ana Test, New');
    expect(reportRowLabel({ ...base, reporter: { uid: 'u1', name: '' }, investigationStatus: 'investigating' })).toBe(
      'Fake ID, QR code owner: Juan Test, 10:42 AM, reported by Unknown inspector, Under investigation',
    );
  });

  it('field checks are text, not colour only', () => {
    expect(fieldCheckText({ field: 'vendorId', status: 'mismatch' })).toBe('Vendor ID: Does not match');
    expect(fieldCheckText({ field: 'fullName', status: 'match' })).toBe('Name: Matches');
    expect(fieldCheckText({ field: 'expiryDate', status: 'unread' })).toBe('Expiry date: Could not be read');
  });

  it('allowed transitions: Reopen only for Resolved', () => {
    expect(investigationActions('new').map((a) => a.label)).toEqual(['Mark under investigation', 'Resolve']);
    expect(investigationActions('investigating').map((a) => a.label)).toEqual(['Resolve']);
    expect(investigationActions('resolved')).toEqual([{ to: 'investigating', label: 'Reopen' }]);
    expect(transitionText('new', 'investigating')).toBe('New → Under investigation');
    expect(transitionText(null, null)).toBe('Note');
  });

  it('location text and the Google Maps link', () => {
    expect(formatLocation({ lat: 10.29361, lng: 123.90245, accuracyM: 12 })).toBe('10.29361, 123.90245 (± 12 m)');
    expect(formatLocation({ lat: 10.3, lng: 123.9, accuracyM: null })).toBe('10.30000, 123.90000');
    expect(mapsUrl({ lat: 10.29361, lng: 123.90245 })).toBe('https://www.google.com/maps/search/?api=1&query=10.29361,123.90245');
  });
});

describe('ownerCaution', () => {
  it('warns that the presenter may not be the QR owner only for card/record mismatches', () => {
    const { ownerCaution } = jest.requireActual<typeof import('../report-labels')>('../report-labels');
    expect(ownerCaution('id-mismatch')).toMatch(/may not be the owner/);
    expect(ownerCaution('mismatch')).toMatch(/may not be the owner/);
    for (const status of ['not-registered', 'tampered', 'revoked'] as const) expect(ownerCaution(status)).toBeNull();
  });
});
