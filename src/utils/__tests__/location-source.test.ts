/** ci-location-verification AC36: where a vendor's pin came from. Synthetic data only. */
import * as locationSourceModule from '@/utils/location-source';
import { locationSource, verifiedDate, verifiedDateTime, verifiedText } from '@/utils/location-source';

const VERIFIED = { byName: 'Ana Cruz', at: '2026-12-14T02:00:00.000Z', accuracyM: 11.2, hasPhoto: true };
const PIN = '10.293400,123.901200';

describe('locationSource', () => {
  it('on-site with a pin and a verification', () => {
    expect(locationSource({ businessLocation: PIN, locationVerification: VERIFIED })).toBe('on-site');
  });
  it('portal for a pin without a verification', () => {
    expect(locationSource({ businessLocation: PIN, locationVerification: null })).toBe('portal');
    expect(locationSource({ businessLocation: PIN })).toBe('portal');
  });
  it('none without a (valid) pin, even with a verification', () => {
    expect(locationSource({ businessLocation: null, locationVerification: VERIFIED })).toBe('none');
    expect(locationSource({})).toBe('none');
    expect(locationSource({ businessLocation: 'nowhere' })).toBe('none');
  });
});

describe('verifiedText', () => {
  it('"Verified on site by Ana Cruz · 14 Dec 2026 · ±12 m" (Manila date, accuracy rounded up)', () => {
    expect(verifiedText(VERIFIED)).toBe('Verified on site by Ana Cruz · 14 Dec 2026 · ±12 m');
    expect(verifiedDate('2026-12-13T16:30:00.000Z')).toBe('14 Dec 2026');
    expect(verifiedDate('bad')).toBeNull();
    expect(verifiedText({ byName: ' ', at: 'bad', accuracyM: 5 })).toBe('Verified on site by an inspector · ±5 m');
  });
});

describe('verifiedDateTime', () => {
  it('"14 Dec 2026, 10:05 AM" in Asia/Manila; null when invalid', () => {
    expect(verifiedDateTime('2026-12-14T02:05:00.000Z')).toBe('14 Dec 2026, 10:05 AM');
    expect(verifiedDateTime('2026-12-14T04:30:00.000Z')).toBe('14 Dec 2026, 12:30 PM');
    expect(verifiedDateTime('2026-12-13T16:00:00.000Z')).toBe('14 Dec 2026, 12:00 AM');
    expect(verifiedDateTime('nope')).toBeNull();
  });
});

describe('pinChanged is gone (ci-location-live-view)', () => {
  it('is no longer exported', () => {
    expect(locationSourceModule).not.toHaveProperty('pinChanged');
  });
});
