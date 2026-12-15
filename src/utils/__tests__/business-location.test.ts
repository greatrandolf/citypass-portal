/**
 * business-location-map pin parsing and display. The geocoding lookup and the form pin are gone
 * (ci-location-live-view Q9): the portal never sets a pin. Synthetic data only.
 */
import * as businessLocation from '@/utils/business-location';
import { displayBusinessLocation, parseBusinessLocation } from '@/utils/business-location';
import { toVendorDetails, validateVendorForm } from '@/utils/validation';
import { EMPTY_VENDOR_FORM } from '@/hooks/use-vendor-form';

describe('parseBusinessLocation', () => {
  it('reads a Cebu pin', () => {
    expect(parseBusinessLocation('10.2934, 123.9012')).toEqual({ lat: 10.2934, lng: 123.9012 });
  });
  it.each(['', 'abc', '10.29', '123.90,10.29', '0,0', '51.5,-0.12', '10.29;123.90', null, undefined])('rejects %p', (raw) => {
    expect(parseBusinessLocation(raw)).toBeNull();
  });
  it('displays for people', () => {
    expect(displayBusinessLocation({ lat: 10.2934, lng: 123.9012 })).toBe('10.293400, 123.901200');
  });
});

describe('no geocoding and no form pin (ci-location-live-view Q9, AC16, AC18)', () => {
  it('exports only the parsing and display helpers (no geocoding, no storage formatter)', () => {
    expect(Object.keys(businessLocation).sort()).toEqual(
      ['DEFAULT_CENTER', 'DEFAULT_ZOOM', 'PH_BOUNDS', 'PIN_ZOOM', 'displayBusinessLocation', 'parseBusinessLocation'].sort(),
    );
  });

  it('the vendor form holds and sends no pin', () => {
    expect(EMPTY_VENDOR_FORM).not.toHaveProperty('businessLocation');
    const values = { ...EMPTY_VENDOR_FORM, fullName: 'Testa Vendor', associationCode: 'TVA', businessType: 'Dry goods', businessAddress: 'P. Burgos', expiryDate: '2099-12-31' };
    expect(validateVendorForm(values, new Date('2026-12-14T00:00:00Z'))).toEqual({});
    expect(toVendorDetails(values)).not.toHaveProperty('businessLocation');
  });
});
