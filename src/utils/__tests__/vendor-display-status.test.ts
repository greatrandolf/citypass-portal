/** ci-pending-status AC18 [U] and AC31 [U]: the display status helpers; the printed card never shows it. Synthetic data only. */
import { toIdCardData } from '@/hooks/use-vendor-workspace';
import type { Vendor } from '@/services';
import { EXPIRY_STATUS_LABEL, type ExpiryStatus } from '@/utils/expiry';
import { buildIdCardsHtml } from '@/utils/id-card-html';
import { locationSource } from '@/utils/location-source';
import { CARD_STATUS_LABEL, cardStatus, isLocationVerified, isPendingCi } from '@/utils/vendor-display-status';

import { TEST_VENDORS } from '../../../jest/fakes';

const VERIFIED = { byName: 'Test Inspector', at: '2026-12-14T02:00:00.000Z', accuracyM: 12, hasPhoto: true };
const PIN = '10.293400,123.901200';

const LOCATIONS: Pick<Vendor, 'businessLocation' | 'locationVerification'>[] = [
  { businessLocation: PIN, locationVerification: VERIFIED },
  { businessLocation: PIN, locationVerification: null },
  { businessLocation: null, locationVerification: VERIFIED },
  { businessLocation: 'nowhere', locationVerification: VERIFIED },
  { businessLocation: null, locationVerification: null },
];

describe('isLocationVerified / isPendingCi (AC18)', () => {
  it('isLocationVerified matches locationSource(v) === "on-site"', () => {
    for (const v of LOCATIONS) expect(isLocationVerified(v)).toBe(locationSource(v) === 'on-site');
    expect(isLocationVerified(LOCATIONS[0])).toBe(true);
    expect(isLocationVerified(LOCATIONS[1])).toBe(false);
  });

  it('pending = not deactivated and not verified; a deactivated vendor is never pending', () => {
    for (const v of LOCATIONS) {
      expect(isPendingCi({ status: 'revoked', ...v })).toBe(false);
      expect(isPendingCi({ status: 'active', ...v })).toBe(!isLocationVerified(v));
    }
  });
});

describe('cardStatus and labels (AC18)', () => {
  it('splits Active only', () => {
    expect(cardStatus('active', false)).toBe('pending-ci');
    expect(cardStatus('active', true)).toBe('active');
    expect(cardStatus('expiring-soon', false)).toBe('expiring-soon');
    expect(cardStatus('expired', false)).toBe('expired');
    expect(cardStatus('expiring-soon', true)).toBe('expiring-soon');
    expect(cardStatus(null, false)).toBeNull();
    expect(cardStatus(null, true)).toBeNull();
  });

  it('labels', () => {
    expect(CARD_STATUS_LABEL['pending-ci']).toBe('Pending CI');
    for (const s of ['active', 'expiring-soon', 'expired'] as ExpiryStatus[]) expect(CARD_STATUS_LABEL[s]).toBe(EXPIRY_STATUS_LABEL[s]);
    expect(EXPIRY_STATUS_LABEL).toEqual({ active: 'Active', 'expiring-soon': 'Expiring Soon', expired: 'Expired' });
  });
});

describe('printed card (AC31)', () => {
  it('the HTML of a pending and a verified vendor is identical and names no status', () => {
    const base = TEST_VENDORS[0];
    const pending: Vendor = { ...base, status: 'active', businessLocation: null, locationVerification: null };
    const verified: Vendor = { ...base, status: 'active', businessLocation: PIN, locationVerification: VERIFIED };
    expect(isPendingCi(pending)).toBe(true);
    expect(isPendingCi(verified)).toBe(false);
    const a = buildIdCardsHtml([toIdCardData(pending)]);
    const b = buildIdCardsHtml([toIdCardData(verified)]);
    expect(a).toBe(b);
    expect(a).not.toContain('Pending');
    expect(a).not.toContain('Active');
  });
});
