/** Callable-backed `PublicPassService`. The token travels in the request body, never in a URL. */
import type { CallFn } from '@/services/firebase/callables';
import { functionsCode } from '@/services/firebase/errors';
import type { PublicPassService } from '@/services/public-pass';

export function createFirebasePublicPassService({ call }: { call: CallFn }): PublicPassService {
  return {
    async open(token) {
      try {
        return await call('getPublicPass', { token });
      } catch (error) {
        if (functionsCode(error) === 'not-found') return null;
        throw error;
      }
    },
  };
}
