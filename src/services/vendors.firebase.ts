/**
 * Firebase implementation of `VendorService`: reads `vendors` and `associations` from Firestore, writes through the
 * Cloud Functions callables (`issueVendor`, `updateVendor`, `setVendorStatus`, `importVendors`, `setVendorPhoto`, `peekNextVendorId`,
 * `getVendorLocationPhoto`), listens to one vendor's location (`watchLocation`, `onSnapshot`),
 * uploads photos to Storage under `vendor-photos/{vendorId}/`, and resolves `photoPath` to a
 * download URL. Only `services/index.ts` wires it up.
 */
import type { VendorDto } from '@/services/firebase/dto';
import { functionsCode, toVendorError } from '@/services/firebase/errors';
import type { VendorBackend } from '@/services/firebase/vendor-backend';
import {
  VENDOR_ERROR_MESSAGES,
  VendorError,
  type ImportResult,
  type IssuedVendor,
  type NewVendorInput,
  type Vendor,
  type VendorLocationLive,
  type VendorService,
  type VendorUpdateInput,
} from '@/services/vendors';
import { compareVendorIds } from '@/utils/vendor-id';

/** Storage rules accept JPEG/PNG up to 2 MB. */
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png' };

export type PhotoUpload = { base64: string; contentType: 'image/jpeg' | 'image/png'; extension: string };

/** Parses a picked photo `data:` URI; throws `VendorError('photo')` for unsupported or oversized images. */
export function parsePhotoDataUri(uri: string): PhotoUpload {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(uri);
  const mime = match?.[1].toLowerCase();
  const extension = mime ? PHOTO_TYPES[mime] : undefined;
  if (!match || !mime || !extension) {
    throw new VendorError('photo', 'Use a JPG or PNG photo.');
  }
  const base64 = match[2].replace(/\s/g, '');
  const bytes = Math.floor((base64.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
  if (bytes > MAX_PHOTO_BYTES) throw new VendorError('photo', 'The photo must be 2 MB or smaller.');
  return { base64, contentType: extension === 'png' ? 'image/png' : 'image/jpeg', extension };
}

/** The location part of a vendor DTO; the photo path and verifier uid never get here (`vendorFromDoc`). */
export function locationLiveOf(dto: VendorDto): VendorLocationLive {
  return {
    businessAddress: dto.businessAddress,
    businessLocation: dto.businessLocation ?? null,
    locationVerification: dto.locationVerification ?? null,
  };
}

/** The `issueVendor` payload: never a pin (ci-location-live-view), never the photo (uploaded after). */
function issuePayload(input: NewVendorInput) {
  // Runtime strip too: an untyped caller could still pass these keys.
  const { photoUri: _photoUri, businessLocation: _pin, ...details } = input as NewVendorInput & { businessLocation?: unknown };
  return details;
}

/** The `updateVendor` patch: never the locked business address or pin (ci-location-live-view Q5). */
function updatePatch(input: VendorUpdateInput) {
  const {
    businessAddress: _address,
    businessLocation: _pin,
    ...patch
  } = input as VendorUpdateInput & { businessAddress?: unknown; businessLocation?: unknown };
  return patch;
}

export type FirebaseVendorOptions = {
  backend: VendorBackend;
  /** File name stem for uploads (default: current epoch ms). */
  fileStem?: () => string;
};

export function createFirebaseVendorService({
  backend,
  fileStem = () => String(Date.now()),
}: FirebaseVendorOptions): VendorService {
  // Download URLs are stable per object; cache them so list refetches do not re-resolve every photo.
  const urlCache = new Map<string, Promise<string | null>>();

  function photoUrl(path: string | null): Promise<string | null> {
    if (!path) return Promise.resolve(null);
    let pending = urlCache.get(path);
    if (!pending) {
      pending = backend.downloadUrl(path).catch(() => {
        urlCache.delete(path);
        return null; // Unreadable photo: show the initials placeholder.
      });
      urlCache.set(path, pending);
    }
    return pending;
  }

  async function toVendor({ photoPath, ...dto }: VendorDto): Promise<Vendor> {
    return { ...dto, photoUri: await photoUrl(photoPath) };
  }

  /** Upload to `vendor-photos/{id}/<stem>.<ext>`, then `setVendorPhoto` (which checks the object exists). */
  async function attachPhoto(id: string, dataUri: string): Promise<VendorDto> {
    const photo = parsePhotoDataUri(dataUri);
    const path = `vendor-photos/${id}/${fileStem()}.${photo.extension}`;
    try {
      await backend.uploadPhoto(path, photo.base64, photo.contentType);
    } catch (error) {
      throw toVendorError(error);
    }
    return backend.call('setVendorPhoto', { vendorId: id, photoPath: path });
  }

  async function guarded<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      throw toVendorError(error);
    }
  }

  return {
    list: () =>
      guarded(async () => {
        const dtos = await backend.listVendors();
        const vendors = await Promise.all(dtos.map(toVendor));
        return vendors.sort((a, b) => compareVendorIds(a.id, b.id));
      }),

    get: (id) =>
      guarded(async () => {
        const dto = await backend.getVendor(id);
        return dto ? toVendor(dto) : null;
      }),

    peekNextId: () => guarded(async () => (await backend.call('peekNextVendorId')).id),

    create: (input: NewVendorInput) =>
      guarded(async (): Promise<IssuedVendor> => {
        const issued = await backend.call('issueVendor', issuePayload(input));
        if (!input.photoUri) return toVendor(issued);
        try {
          return await toVendor(await attachPhoto(issued.id, input.photoUri));
        } catch (error) {
          // The ID is issued either way; report the photo problem instead of failing the issue.
          const reason = toVendorError(error);
          const message = reason.code === 'photo' ? reason.message : VENDOR_ERROR_MESSAGES.photo;
          return { ...(await toVendor(issued)), photoWarning: `${message} Use Upload in the queue to add it.` };
        }
      }),

    updatePhoto: (id, photoUri) =>
      guarded(async () => {
        const dto = photoUri
          ? await attachPhoto(id, photoUri)
          : await backend.call('setVendorPhoto', { vendorId: id, photoPath: null });
        return toVendor(dto);
      }),

    update: (id, input) =>
      guarded(async () => toVendor(await backend.call('updateVendor', { vendorId: id, patch: updatePatch(input) }))),

    setStatus: (id, active) => guarded(async () => toVendor(await backend.call('setVendorStatus', { vendorId: id, active }))),

    locationPhoto: (id, variant) =>
      guarded(async () => (await backend.call('getVendorLocationPhoto', { vendorId: id, variant })).photo),

    watchLocation: (id, onChange, onError) => {
      let active = true;
      let unsubscribe: (() => void) | null = null;
      const stop = () => {
        if (!active) return;
        active = false;
        unsubscribe?.();
        unsubscribe = null;
      };
      try {
        unsubscribe = backend.watchVendor(
          id,
          (dto, fromCache) => {
            if (active) onChange(dto ? locationLiveOf(dto) : null, { fromCache });
          },
          (error) => {
            if (!active) return;
            // Firestore ends the listener after an error; Retry subscribes again.
            stop();
            onError(toVendorError(error));
          },
        );
      } catch (error) {
        active = false;
        onError(toVendorError(error));
      }
      if (!active) unsubscribe?.();
      return stop;
    },

    listAssociations: () => guarded(() => backend.listAssociations()),

    importRows: ({ sourceName, associations, rows }) =>
      guarded(async (): Promise<ImportResult> => {
        const result = await backend
          .call('importVendors', { sourceName, associations, rows })
          .catch((error: unknown) => {
            // The server keeps committing after the client gives up, so a retry is safe (duplicates are skipped).
            if (functionsCode(error) === 'deadline-exceeded') throw new VendorError('import-timeout');
            throw error;
          });
        return {
          created: await Promise.all(result.created.map(toVendor)),
          skipped: result.skipped,
          warnings: result.warnings,
          associations: result.associations,
          sourceName: result.sourceName,
        };
      }),
  };
}
