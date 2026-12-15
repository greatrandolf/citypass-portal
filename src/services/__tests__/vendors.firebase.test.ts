/** Firebase VendorService logic against a fake backend (no Firebase, no network). */
import type { CallFn } from '@/services/firebase/callables';
import type { CallableContract, CallableName, VendorDto } from '@/services/firebase/dto';
import { locationVerificationFromDoc, vendorFromDoc, type VendorBackend } from '@/services/firebase/vendor-backend';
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
  const watch = { onNext: null as null | ((d: VendorDto | null, fromCache: boolean) => void), onError: null as null | ((e: unknown) => void) };
  const unsubscribe = jest.fn();
  const backend: VendorBackend & { uploadPhoto: jest.Mock; downloadUrl: jest.Mock; watchVendor: jest.Mock } = {
    listVendors: jest.fn(async () => docs),
    listAssociations: jest.fn(async () => ASSOCIATIONS),
    getVendor: jest.fn(async (id: string) => docs.find((d) => d.id === id) ?? null),
    // Typed per callable by `CallFn`; the fake dispatches by name.
    call: call as unknown as CallFn,
    uploadPhoto: jest.fn(async () => undefined),
    downloadUrl: jest.fn(async (path: string) => `https://storage.example/${encodeURIComponent(path)}`),
    watchVendor: jest.fn((_id: string, onNext: (d: VendorDto | null, fromCache: boolean) => void, onError: (e: unknown) => void) => {
      watch.onNext = onNext;
      watch.onError = onError;
      return unsubscribe;
    }),
  };
  return { backend, call, watch, unsubscribe };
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
    const { businessAddress: _address, ...editable } = details;
    const input = { ...editable, fullName: 'Renamed Vendor', expiryDate: '2028-01-01' };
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

  it('deactivates and restores through setVendorStatus; not-found maps to VendorError (vendor-deactivate AC2, AC4)', async () => {
    const { backend, call } = fakeBackend({
      setVendorStatus: async (req) => {
        if (req.vendorId === 'CEB-VND-2026-9999') throw Object.assign(new Error('x'), { code: 'functions/not-found' });
        return dto({ status: req.active ? 'active' : 'revoked' });
      },
    });
    const svc = createFirebaseVendorService({ backend });
    expect((await svc.setStatus('CEB-VND-2026-0418', false)).status).toBe('revoked');
    expect(call).toHaveBeenLastCalledWith('setVendorStatus', { vendorId: 'CEB-VND-2026-0418', active: false });
    expect((await svc.setStatus('CEB-VND-2026-0418', true)).status).toBe('active');
    expect(call).toHaveBeenLastCalledWith('setVendorStatus', { vendorId: 'CEB-VND-2026-0418', active: true });
    await expect(svc.setStatus('CEB-VND-2026-9999', false)).rejects.toMatchObject({ code: 'not-found' });
  });

  it('imports rows (with associations) through importVendors and maps the result', async () => {
    const { backend, call } = fakeBackend({
      importVendors: async (req) => ({
        created: [dto({ id: 'CEB-VND-2026-0422', fullName: req.rows[0].fullName })],
        skipped: [
          { sheet: 'Sheet1', row: 5, reason: 'A vendor with the same details is already registered in this association' },
          {
            sheet: 'Sheet1',
            row: 6,
            reason: 'A vendor with the same details is already registered in this association',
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
      { sheet: 'Sheet1', row: 5, reason: 'A vendor with the same details is already registered in this association' },
      {
        sheet: 'Sheet1',
        row: 6,
        reason: 'A vendor with the same details is already registered in this association',
        fullName: 'TESTA VENDOR',
        duplicateOf: { id: 'CEB-VND-2026-0001', fullName: 'Testa Vendor' },
      },
    ]);
    expect(result.warnings).toEqual([{ sheet: 'Sheet1', row: 4, message: 'Type of business is missing' }]);
    expect(result.associations).toEqual(ASSOCIATIONS);
    expect(result.sourceName).toBe('list.xlsx');
  });

  it('maps an importVendors client timeout to a "some rows may have been saved" error', async () => {
    const { backend } = fakeBackend({
      importVendors: async () => {
        throw Object.assign(new Error('deadline-exceeded'), { code: 'functions/deadline-exceeded' });
      },
    });
    const svc = createFirebaseVendorService({ backend });
    const row = { sheet: 'Sheet1', row: 4, ...details };
    const error = await svc.importRows({ sourceName: 'list.xlsx', associations: ASSOCIATIONS, rows: [row] }).catch((e) => e);
    expect(error).toBeInstanceOf(VendorError);
    expect(error.message).toBe(
      'The import took too long. Some rows may have been saved — import the same file again; saved rows are skipped as duplicates.',
    );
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

/** ci-location-verification AC35: the on-site verification as officers see it; locationPhoto. */
describe('location verification', () => {
  const at = { toDate: () => new Date('2026-12-14T02:00:00.000Z') };
  const stored = {
    method: 'on-site',
    byUid: 'inspector-uid-1',
    byName: 'Ana Cruz',
    at,
    accuracyM: 12,
    photoPath: 'ci-location-photos/CEB-VND-2026-0418/req1.jpg',
  };

  it('vendorFromDoc maps it to { byName, at (ISO), accuracyM, hasPhoto }; byUid and photoPath never reach the vendor', () => {
    const mapped = vendorFromDoc('CEB-VND-2026-0418', { ...dto(), businessLocation: '10.293400,123.901200', locationVerification: stored });
    expect(mapped.locationVerification).toEqual({ byName: 'Ana Cruz', at: '2026-12-14T02:00:00.000Z', accuracyM: 12, hasPhoto: true });
    const text = JSON.stringify(mapped);
    expect(text).not.toContain('inspector-uid-1');
    expect(text).not.toContain('ci-location-photos');
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['not an object', 'on-site'],
    ['wrong method', { ...stored, method: 'portal' }],
    ['no name', { ...stored, byName: undefined }],
    ['no accuracy', { ...stored, accuracyM: '12' }],
    ['no timestamp', { ...stored, at: '2026-12-14' }],
  ])('maps a %s verification to null', (_label, value) => {
    expect(locationVerificationFromDoc(value)).toBeNull();
    expect(vendorFromDoc('CEB-VND-2026-0418', { ...dto(), locationVerification: value }).locationVerification).toBeNull();
  });

  it('a verification without a photo has hasPhoto false', () => {
    expect(locationVerificationFromDoc({ ...stored, photoPath: '' })).toMatchObject({ hasPhoto: false });
  });

  it('list and update keep the verification from the backend', async () => {
    const verification = { byName: 'Ana Cruz', at: '2026-12-14T02:00:00.000Z', accuracyM: 12, hasPhoto: true };
    const { backend } = fakeBackend(
      { updateVendor: async () => dto({ businessLocation: '10.293400,123.901200', locationVerification: null }) },
      [dto({ businessLocation: '10.293400,123.901200', locationVerification: verification })],
    );
    const service = createFirebaseVendorService({ backend });
    expect((await service.list())[0].locationVerification).toEqual(verification);
    const { businessAddress: _address, ...editable } = details;
    const updated = await service.update('CEB-VND-2026-0418', { ...editable, expiryDate: '2027-11-24' });
    expect(updated.locationVerification).toBeNull();
  });

  it('locationPhoto calls getVendorLocationPhoto and returns the data URI', async () => {
    const { backend, call } = fakeBackend({ getVendorLocationPhoto: async () => ({ photo: 'data:image/jpeg;base64,AAAA' }) });
    const service = createFirebaseVendorService({ backend });
    await expect(service.locationPhoto('CEB-VND-2026-0418', 'full')).resolves.toBe('data:image/jpeg;base64,AAAA');
    expect(call).toHaveBeenCalledWith('getVendorLocationPhoto', { vendorId: 'CEB-VND-2026-0418', variant: 'full' });
  });

  it('locationPhoto maps a refusal to a VendorError', async () => {
    const { backend } = fakeBackend({
      getVendorLocationPhoto: async () => {
        throw Object.assign(new Error('x'), { code: 'functions/not-found' });
      },
    });
    const service = createFirebaseVendorService({ backend });
    await expect(service.locationPhoto('CEB-VND-2026-0418', 'thumb')).rejects.toMatchObject({ code: 'not-found' });
  });
});

/** ci-location-live-view AC13: the live location listener. */
describe('watchLocation (AC13)', () => {
  const verification = { byName: 'Ana Cruz', at: '2026-12-14T02:00:00.000Z', accuracyM: 12, hasPhoto: true };
  const PHOTO_PATH = 'ci-location-photos/CEB-VND-2026-0418/req1.jpg';

  it('maps a snapshot to the location only, passing fromCache through', () => {
    const { backend, watch } = fakeBackend();
    const service = createFirebaseVendorService({ backend });
    const onChange = jest.fn();
    service.watchLocation('CEB-VND-2026-0418', onChange, jest.fn());
    expect(backend.watchVendor).toHaveBeenCalledWith('CEB-VND-2026-0418', expect.any(Function), expect.any(Function));
    // The doc mapping (`vendorFromDoc`) has already dropped the uid and the photo path.
    const mapped = vendorFromDoc('CEB-VND-2026-0418', {
      ...dto({ businessLocation: '10.293400,123.901200', photoPath: 'vendor-photos/CEB-VND-2026-0418/a.jpg' }),
      locationVerification: { method: 'on-site', byUid: 'inspector-uid-1', byName: 'Ana Cruz', at: { toDate: () => new Date(verification.at) }, accuracyM: 12, photoPath: PHOTO_PATH },
    });
    watch.onNext?.(mapped, true);
    watch.onNext?.(mapped, false);
    expect(onChange).toHaveBeenNthCalledWith(
      1,
      { businessAddress: 'Test Street 1', businessLocation: '10.293400,123.901200', locationVerification: verification },
      { fromCache: true },
    );
    expect(onChange).toHaveBeenNthCalledWith(2, expect.anything(), { fromCache: false });
    const live = onChange.mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(live).sort()).toEqual(['businessAddress', 'businessLocation', 'locationVerification']);
    const text = JSON.stringify(onChange.mock.calls);
    expect(text).not.toContain('photoPath');
    expect(text).not.toContain('byUid');
    expect(text).not.toContain('inspector-uid-1');
    expect(text).not.toContain('ci-location-photos/');
    expect(text).not.toContain('vendor-photos/');
  });

  it('passes null for a missing doc, and a pin-less vendor as nulls', () => {
    const { backend, watch } = fakeBackend();
    const onChange = jest.fn();
    createFirebaseVendorService({ backend }).watchLocation('CEB-VND-2026-0418', onChange, jest.fn());
    watch.onNext?.(null, false);
    watch.onNext?.(dto(), false);
    expect(onChange).toHaveBeenNthCalledWith(1, null, { fromCache: false });
    expect(onChange).toHaveBeenNthCalledWith(2, { businessAddress: 'Test Street 1', businessLocation: null, locationVerification: null }, { fromCache: false });
  });

  it('turns a listen error into a VendorError and ends the listener', () => {
    const { backend, watch, unsubscribe } = fakeBackend();
    const onChange = jest.fn();
    const onError = jest.fn();
    createFirebaseVendorService({ backend }).watchLocation('CEB-VND-2026-0418', onChange, onError);
    watch.onError?.(Object.assign(new Error('denied'), { code: 'permission-denied' }));
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0]).toBeInstanceOf(VendorError);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    // Nothing more after the error.
    watch.onNext?.(dto(), false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('returns an idempotent unsubscribe; no emits after it', () => {
    const { backend, watch, unsubscribe } = fakeBackend();
    const onChange = jest.fn();
    const stop = createFirebaseVendorService({ backend }).watchLocation('CEB-VND-2026-0418', onChange, jest.fn());
    stop();
    stop();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    watch.onNext?.(dto(), false);
    expect(onChange).not.toHaveBeenCalled();
  });
});

/** ci-location-live-view AC14: the portal never sends the locked fields. */
describe('locked fields are never sent (AC14)', () => {
  it('update sends no businessAddress and no businessLocation, even from an untyped caller', async () => {
    const { backend, call } = fakeBackend({ updateVendor: async () => dto() });
    const service = createFirebaseVendorService({ backend });
    const { businessAddress: _address, ...editable } = details;
    // An older caller shape: the extra keys must be stripped at runtime too.
    const legacy = { ...details, expiryDate: '2027-11-24', businessLocation: '10.300000,123.900000' } as unknown as Parameters<typeof service.update>[1];
    await service.update('CEB-VND-2026-0418', legacy);
    await service.update('CEB-VND-2026-0418', { ...editable, expiryDate: '2027-11-24' });
    for (const [, payload] of call.mock.calls) {
      const patch = (payload as { patch: Record<string, unknown> }).patch;
      expect(patch).not.toHaveProperty('businessAddress');
      expect(patch).not.toHaveProperty('businessLocation');
      expect(patch).toMatchObject({ fullName: details.fullName, expiryDate: '2027-11-24' });
    }
  });

  it('create sends no businessLocation to issueVendor', async () => {
    const { backend, call } = fakeBackend({ issueVendor: async () => dto() });
    const service = createFirebaseVendorService({ backend });
    const legacy = { ...details, expiryDate: '2027-11-24', photoUri: null, businessLocation: '10.293400,123.901200' } as unknown as Parameters<typeof service.create>[0];
    await service.create(legacy);
    const payload = call.mock.calls[0][1] as Record<string, unknown>;
    expect(call.mock.calls[0][0]).toBe('issueVendor');
    expect(payload).not.toHaveProperty('businessLocation');
    expect(payload).not.toHaveProperty('photoUri');
    expect(payload).toMatchObject({ businessAddress: 'Test Street 1' });
  });
});
