import { createFakeVendorService } from '../../../jest/fakes/vendors';
import { TEST_VENDORS } from '../../../jest/fakes/data';
import type { NewVendorInput } from '@/services';

// Synthetic test data only. The fake mirrors the backend rule: a duplicate only when every detail matches.
const bravo = TEST_VENDORS[1];
const input = (over: Partial<NewVendorInput> = {}): NewVendorInput => ({
  fullName: bravo.fullName,
  associationCode: bravo.associationCode,
  businessType: bravo.businessType,
  businessAddress: bravo.businessAddress,
  contactNumber: null,
  sex: null,
  birthDate: null,
  civilStatus: null,
  birthPlace: null,
  residentialAddress: null,
  registeredBarangay: null,
  emergencyContactName: null,
  emergencyContactAddress: null,
  emergencyContactNumber: null,
  expiryDate: '2027-11-24',
  photoUri: null,
  ...over,
});

describe('vendor duplicate rule (fake service)', () => {
  it('rejects a vendor whose every detail matches, ignoring case and spaces', async () => {
    const service = createFakeVendorService();
    await expect(service.create(input({ fullName: '  bravo   TESTVENDOR ', businessType: 'candles' }))).rejects.toMatchObject({ code: 'duplicate' });
  });

  it('creates a same-name vendor in the same association with a different business type', async () => {
    const service = createFakeVendorService();
    const created = await service.create(input({ businessType: 'DRY GOODS' }));
    expect(created.fullName).toBe(bravo.fullName);
    expect(created.id).not.toBe(bravo.id);
  });

  it('creates a same-name vendor when any other detail differs (blank vs filled included)', async () => {
    const service = createFakeVendorService();
    await expect(service.create(input({ contactNumber: '09170000099' }))).resolves.toMatchObject({ fullName: bravo.fullName });
  });
});
