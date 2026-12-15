import { allowPastExpiryForTesting, parseFirebaseConfig } from '@/services/firebase/config';
import { associationFromDoc, vendorFromDoc } from '@/services/firebase/vendor-backend';

describe('parseFirebaseConfig (Amendment A)', () => {
  const full = {
    apiKey: 'k',
    authDomain: 'example.firebaseapp.com',
    projectId: 'example',
    storageBucket: 'example.appspot.com',
    messagingSenderId: '1',
    appId: '1:1:web:1',
  };

  it('returns the trimmed config', () => {
    expect(parseFirebaseConfig({ ...full, apiKey: ' k ' })).toEqual(full);
  });

  it('names every missing EXPO_PUBLIC_FIREBASE_* variable', () => {
    expect(() => parseFirebaseConfig({ ...full, apiKey: '', appId: undefined })).toThrow(
      /EXPO_PUBLIC_FIREBASE_API_KEY, EXPO_PUBLIC_FIREBASE_APP_ID/,
    );
  });
});

describe('vendorFromDoc', () => {
  it('maps a Firestore vendor doc (Timestamp issuedAt) to the DTO shape', () => {
    const issuedAt = { toDate: () => new Date('2026-11-03T01:00:00Z') };
    expect(
      vendorFromDoc('CEB-VND-2026-0418', {
        id: 'CEB-VND-2026-0418',
        fullName: 'Testa Vendor',
        fullNameKey: 'testa vendor',
        associationCode: 'TVA',
        associationName: 'TEST VENDORS ASSOCIATION',
        businessType: 'DRY GOODS',
        businessAddress: 'TEST STREET',
        contactNumber: '09170000001',
        sex: 'F',
        birthDate: '1980-03-04',
        civilStatus: 'SINGLE',
        birthPlace: null,
        residentialAddress: 'TEST ROAD',
        registeredBarangay: null,
        emergencyContactName: 'Testo Contacta',
        emergencyContactNumber: '',
        expiryDate: '2027-11-24',
        photoPath: null,
        issuedAt,
        issuedBy: 'uid',
        source: 'import',
        importName: 'list.xlsx',
        status: 'active',
        qrToken: 'CP1.a.b',
      }),
    ).toEqual({
      id: 'CEB-VND-2026-0418',
      fullName: 'Testa Vendor',
      associationCode: 'TVA',
      associationName: 'TEST VENDORS ASSOCIATION',
      businessType: 'DRY GOODS',
      businessAddress: 'TEST STREET',
      contactNumber: '09170000001',
      sex: 'F',
      birthDate: '1980-03-04',
      civilStatus: 'SINGLE',
      birthPlace: null,
      residentialAddress: 'TEST ROAD',
      registeredBarangay: null,
      emergencyContactName: 'Testo Contacta',
      emergencyContactAddress: null,
      emergencyContactNumber: null,
      expiryDate: '2027-11-24',
      businessLocation: null,
      photoPath: null,
      issuedAt: '2026-11-03T01:00:00.000Z',
      source: 'import',
      importName: 'list.xlsx',
      status: 'active',
      qrToken: 'CP1.a.b',
      // ci-location-verification: no verification on the doc → null.
      locationVerification: null,
    });
  });

  it('reads missing fields as empty/null (older docs still list)', () => {
    expect(vendorFromDoc('CEB-VND-2026-0001', { sex: 'X', contactNumber: '' })).toMatchObject({
      id: 'CEB-VND-2026-0001',
      associationCode: '',
      businessType: '',
      contactNumber: null,
      sex: null,
      source: 'manual',
      status: 'active',
      qrToken: null,
    });
  });
});

describe('associationFromDoc', () => {
  it('maps code + name and drops docs without a name', () => {
    expect(associationFromDoc('TVA', { code: 'TVA', name: 'TEST VENDORS ASSOCIATION' })).toEqual({
      code: 'TVA',
      name: 'TEST VENDORS ASSOCIATION',
    });
    expect(associationFromDoc('X', {})).toBeNull();
  });
});

describe('allowPastExpiryForTesting', () => {
  const original = process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS;
  afterEach(() => {
    if (original === undefined) delete process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS;
    else process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = original;
  });

  it('is true only when the portal uses the emulators', () => {
    process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = '1';
    expect(allowPastExpiryForTesting()).toBe(true);
    process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = '0';
    expect(allowPastExpiryForTesting()).toBe(false);
    delete process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS;
    expect(allowPastExpiryForTesting()).toBe(false);
  });
});
