import type { CallFn } from '@/services/firebase/callables';
import { createFirebasePublicPassService } from '@/services/public-pass.firebase';

const service = (call: jest.Mock) => createFirebasePublicPassService({ call: call as unknown as CallFn });

describe('createFirebasePublicPassService', () => {
  it('calls getPublicPass with the token and returns its answer', async () => {
    const pass = { id: 'CEB-VND-2026-0418' };
    const call = jest.fn(async () => pass);
    await expect(service(call).open('CP1.a.b')).resolves.toBe(pass);
    expect(call).toHaveBeenCalledWith('getPublicPass', { token: 'CP1.a.b' });
  });

  it('is null only for not-found; every other error is passed on', async () => {
    await expect(service(jest.fn().mockRejectedValue({ code: 'functions/not-found' })).open('x')).resolves.toBeNull();
    for (const code of ['functions/internal', 'functions/unavailable', 'functions/resource-exhausted']) {
      await expect(service(jest.fn().mockRejectedValue({ code })).open('x')).rejects.toEqual({ code });
    }
  });
});
