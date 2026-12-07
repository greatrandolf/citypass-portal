/** Firebase VendorService logic against a fake backend (no Firebase, no network). */
import type { CallFn } from '@/services/firebase/callables';
import type { CallableContract, CallableName, VendorDto } from '@/services/firebase/dto';
import type { VendorBackend } from '@/services/firebase/vendor-backend';
import { VendorError } from '@/services/vendors';
import { createFirebaseVendorService, MAX_PHOTO_BYTES, parsePhotoDataUri } from '@/services/vendors.firebase';

// Synthetic test data only.
const details = {
  fullName: 'Testa Vendor',
  associationCode: 'TVA',
  businessType: 'Dry goods',
  businessAddress: 'Test Street 1',
  contactNumber: '09170000001',
  sex: 'F' as const,
  birthDate: '1980-03-04',
  civilStatus: null,
  birthPlace: null,
  residentialAddress: null,
  registeredBarangay: null,
  emergencyContactName: null,
  emergencyContactAddress: null,
  emergencyContactNumber: null,
};

const dto = (over: Partial<VendorDto> = {}): VendorDto => ({
  id: 'CEB-VND-2026-0418',
  ...details,
  associationName: 'TEST VENDORS ASSOCIATION',
  expiryDate: '2027-11-24',
  photoPath: null,
  issuedAt: '2026-11-03T01:00:00.000Z',
  source: 'import',
  status: 'active',
  qrToken: 'CP1.payload.signature',
  ...over,
});

type Handlers = { [N in CallableName]?: (req: CallableContract[N]['req']) => Promise<CallableContract[N]['res']> };

const ASSOCIATIONS = [{ code: 'TVA', name: 'TEST VENDORS ASSOCIATION' }];

function fakeBackend(handlers: Handlers = {}, docs: VendorDto[] = []) {
  const call = jest.fn(async (name: CallableName, data?: unknown) => {
    const handler = handlers[name] as ((req: unknown) => Promise<unknown>) | undefined;
    if (!handler) throw new Error(`unexpected call ${name}`);
    return handler(data);
  });
  const backend: VendorBackend & { uploadPhoto: jest.Mock; downloadUrl: jest.Mock } = {
    listVendors: jest.fn(async () => docs),
    listAssociations: jest.fn(async () => ASSOCIATIONS),
    getVendor: jest.fn(async (id: string) => docs.find((d) => d.id === id) ?? null),
    // Typed per callable by `CallFn`; the fake dispatches by name.
    call: call as unknown as CallFn,
    uploadPhoto: jest.fn(async () => undefined),
    downloadUrl: jest.fn(async (path: string) => `https://storage.example/${encodeURIComponent(path)}`),
  };
  return { backend, call };
}

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const JPEG = 'data:image/jpeg;base64,/9j/4AAQ';

describe('Firebase vendor service (Phase B2)', () => {
  it('lists Firestore vendors sorted by ID, resolving photo paths to download URLs (cached)', async () => {
    const { backend } = fakeBackend({}, [
      dto({ id: 'CEB-VND-2026-0420', photoPath: 'vendor-photos/CEB-VND-2026-0420/a.jpg' }),
      dto({ id: 'CEB-VND-2026-0418' }),
    ]);
    const svc = createFirebaseVendorService({ backend });
    const vendors = await svc.list();
    expect(vendors.map((v) => v.id)).toEqual(['CEB-VND-2026-0418', 'CEB-VND-2026-0420']);
    expect(vendors[1].photoUri).toBe('https://storage.example/vendor-photos%2FCEB-VND-2026-0420%2Fa.jpg');
    expect(vendors[0]).toMatchObject({ photoUri: null, qrToken: 'CP1.payload.signature', status: 'active' });
    await svc.list();
    expect(backend.downloadUrl).toHaveBeenCalledTimes(1);
  });

  it('shows initials (null photo) when a download URL cannot be resolved', async () => {
    const { backend } = fakeBackend({}, [dto({ photoPath: 'vendor-photos/CEB-VND-2026-0418/x.jpg' })]);
    backend.downloadUrl.mockRejectedValueOnce(Object.assign(new Error('nope'), { code: 'storage/object-not-found' }));
    const svc = createFirebaseVendorService({ backend });
    expect((await svc.get('CEB-VND-2026-0418'))?.photoUri).toBeNull();
    expect(await svc.get('CEB-VND-2026-9999')).toBeNull();
  });

  it('issues through issueVendor without the photo, then uploads it and calls setVendorPhoto', async () => {
    const issued = dto({ id: 'CEB-VND-2026-0422', source: 'manual' });
    const { backend, call } = fakeBackend({
      issueVendor: async () => issued,
      setVendorPhoto: async (req) => ({ ...issued, photoPath: req.photoPath }),
    });
    const svc = createFirebaseVendorService({ backend, fileStem: () => 'photo1' });
    const vendor = await svc.create({ ...details, expiryDate: '2027-11-24', photoUri: JPEG });
    expect(call).toHaveBeenNthCalledWith(1, 'issueVendor', { ...details, expiryDate: '2027-11-24' });
    expect(backend.uploadPhoto).toHaveBeenCalledWith('vendor-photos/CEB-VND-2026-0422/photo1.jpg', '/9j/4AAQ', 'image/jpeg');
    expect(call).toHaveBeenNthCalledWith(2, 'setVendorPhoto', {
      vendorId: 'CEB-VND-2026-0422',
      photoPath: 'vendor-photos/CEB-VND-2026-0422/photo1.jpg',
    });
    expect(vendor.photoUri).toContain('photo1.jpg');
    expect(vendor.qrToken).toBe('CP1.payload.signature');
    expect(vendor).toMatchObject({ associationName: 'TEST VENDORS ASSOCIATION', businessType: 'Dry goods' });
    expect(vendor).not.toHaveProperty('photoPath');
    expect(vendor.photoWarning).toBeUndefined();
  });

  it('still returns the issued vendor with a warning when the photo upload fails', async () => {
    const issued = dto({ id: 'CEB-VND-2026-0422' });
    const { backend } = fakeBackend({ issueVendor: async () => issued });
    backend.uploadPhoto.mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'storage/unauthorized' }));
    const svc = createFirebaseVendorService({ backend });
    const { photoPath: _photoPath, ...issuedFields } = issued;
    const vendor = await svc.create({ ...issuedFields, photoUri: PNG });
    expect(vendor.id).toBe('CEB-VND-2026-0422');
    expect(vendor.photoUri).toBeNull();
    expect(vendor.photoWarning).toMatch(/could not be uploaded.*Use Upload in the queue/);
  });

  it.each([
    ['functions/already-exists', 'duplicate'],
    ['functions/invalid-argument', 'validation'],
    ['functions/resource-exhausted', 'sequence-exhausted'],
    ['functions/internal', 'unknown'],
  ])('maps issueVendor %s to VendorError %s', async (code, expected) => {
    const { backend } = fakeBackend({
      issueVendor: async () => {
        throw Object.assign(new Error('x'), { code });
      },
    });
    const svc = createFirebaseVendorService({ backend });
    const error = await svc.create({ ...details, expiryDate: '2027-11-24', photoUri: null }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(VendorError);
    expect(error).toMatchObject({ code: expected });
  });

  it('updates and clears photos via setVendorPhoto; not-found maps to VendorError', async () => {
    const { backend, call } = fakeBackend({
      setVendorPhoto: async (req) => {
        if (req.vendorId === 'CEB-VND-2026-9999') throw Object.assign(new Error('x'), { code: 'functions/not-found' });
        return dto({ photoPath: req.photoPath });
      },
    });
    const svc = createFirebaseVendorService({ backend, fileStem: () => 's' });
    expect((await svc.updatePhoto('CEB-VND-2026-0418', PNG)).photoUri).toContain('s.png');
    expect(backend.uploadPhoto).toHaveBeenCalledWith('vendor-photos/CEB-VND-2026-0418/s.png', 'iVBORw0KGgo=', 'image/png');
    expect((await svc.updatePhoto('CEB-VND-2026-0418', null)).photoUri).toBeNull();
    expect(call).toHaveBeenLastCalledWith('setVendorPhoto', { vendorId: 'CEB-VND-2026-0418', photoPath: null });
    await expect(svc.updatePhoto('CEB-VND-2026-9999', null)).rejects.toMatchObject({ code: 'not-found' });
  });

  it('saves edits through updateVendor and maps field errors and duplicates (VE3)', async () => {
    const { backend, call } = fakeBackend({
      updateVendor: async (req) => {
        if (req.patch.fullName === 'Dup Vendor') throw Object.assign(new Error('x'), { code: 'functions/already-exists' });
        if (req.patch.fullName === '') {
          throw Object.assign(new Error('x'), {
            code: 'functions/invalid-argument',
            details: { fieldErrors: { fullName: "Enter the vendor's full name" } },
          });
        }
        return dto({ ...req.patch, photoPath: 'vendor-photos/CEB-VND-2026-0418/a.jpg' });
      },
    });
    const svc = createFirebaseVendorService({ backend });
    const input = { ...details, fullName: 'Renamed Vendor', expiryDate: '2028-01-01' };
    const saved = await svc.update('CEB-VND-2026-0418', input);
    expect(call).toHaveBeenCalledWith('updateVendor', { vendorId: 'CEB-VND-2026-0418', patch: input });
    expect(saved).toMatchObject({ fullName: 'Renamed Vendor', expiryDate: '2028-01-01' });
    expect(saved.photoUri).toContain('a.jpg');
    await expect(svc.update('CEB-VND-2026-0418', { ...input, fullName: 'Dup Vendor' })).rejects.toMatchObject({
      code: 'duplicate',
    });
    await expect(svc.update('CEB-VND-2026-0418', { ...input, fullName: '' })).rejects.toMatchObject({
      code: 'validation',
      fieldErrors: { fullName: "Enter the vendor's full name" },
    });
  });

  it('imports rows (with associations) through importVendors and maps the result', async () => {
    const { backend, call } = fakeBackend({
      importVendors: async (req) => ({
        created: [dto({ id: 'CEB-VND-2026-0422', fullName: req.rows[0].fullName })],
        skipped: [
          { sheet: 'Sheet1', row: 5, reason: 'A vendor with this name is already registered in this association' },
          {
            sheet: 'Sheet1',
            row: 6,
            reason: 'A vendor with this name is already registered in this association',
            fullName: 'TESTA VENDOR',
            duplicateOf: { id: 'CEB-VND-2026-0001', fullName: 'Testa Vendor' },
          },
        ],
        warnings: [{ sheet: 'Sheet1', row: 4, message: 'Type of business is missing' }],
        associations: req.associations,
        sourceName: req.sourceName,
        expiryDate: '2027-11-25',
      }),
    });
    const svc = createFirebaseVendorService({ backend });
    const row = { sheet: 'Sheet1', row: 4, ...details };
    const result = await svc.importRows({ sourceName: 'list.xlsx', associations: ASSOCIATIONS, rows: [row] });
    expect(call).toHaveBeenCalledWith('importVendors', { sourceName: 'list.xlsx', associations: ASSOCIATIONS, rows: [row] });
    expect(result.created[0]).toMatchObject({ id: 'CEB-VND-2026-0422', fullName: 'Testa Vendor', qrToken: 'CP1.payload.signature' });
    // Older rows without duplicateOf pass through unchanged; duplicate details are kept.
    expect(result.skipped).toEqual([
      { sheet: 'Sheet1', row: 5, reason: 'A vendor with this name is already registered in this association' },
      {
        sheet: 'Sheet1',
        row: 6,
        reason: 'A vendor with this name is already registered in this association',
        fullName: 'TESTA VENDOR',
        duplicateOf: { id: 'CEB-VND-2026-0001', fullName: 'Testa Vendor' },
      },
    ]);
    expect(result.warnings).toEqual([{ sheet: 'Sheet1', row: 4, message: 'Type of business is missing' }]);
    expect(result.associations).toEqual(ASSOCIATIONS);
    expect(result.sourceName).toBe('list.xlsx');
  });

  it('lists associations from Firestore', async () => {
    const { backend } = fakeBackend();
    expect(await createFirebaseVendorService({ backend }).listAssociations()).toEqual(ASSOCIATIONS);
  });

  it('peeks the next ID through peekNextVendorId', async () => {
    const { backend } = fakeBackend({ peekNextVendorId: async () => ({ id: 'CEB-VND-2026-0422' }) });
    expect(await createFirebaseVendorService({ backend }).peekNextId()).toBe('CEB-VND-2026-0422');
  });
});

describe('parsePhotoDataUri', () => {
  it('accepts JPEG and PNG data URIs', () => {
    expect(parsePhotoDataUri(JPEG)).toEqual({ base64: '/9j/4AAQ', contentType: 'image/jpeg', extension: 'jpg' });
    expect(parsePhotoDataUri(PNG).extension).toBe('png');
  });

  it('rejects other types and photos over 2 MB', () => {
    expect(() => parsePhotoDataUri('data:image/webp;base64,AAAA')).toThrow('Use a JPG or PNG photo.');
    expect(() => parsePhotoDataUri('https://example.com/a.jpg')).toThrow(VendorError);
    const big = `data:image/jpeg;base64,${'A'.repeat(Math.ceil((MAX_PHOTO_BYTES + 3) / 3) * 4)}`;
    expect(() => parsePhotoDataUri(big)).toThrow('The photo must be 2 MB or smaller.');
  });
});
