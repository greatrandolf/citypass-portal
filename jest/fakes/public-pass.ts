/** TEST-ONLY in-memory PublicPassService (replaces the `getPublicPass` callable in Jest). Synthetic data. */
import type { PublicPass, PublicPassService } from '@/services/public-pass';

export type FakePublicPassService = PublicPassService & {
  /** Makes `token` open `pass`. */
  __add(token: string, pass?: Partial<PublicPass>): PublicPass;
  /** The next call rejects with `error`. */
  __failNext(error: Error): void;
  __reset(): void;
  /** Every token opened, in order. */
  readonly __opened: string[];
};

export function createFakePublicPassService(): FakePublicPassService {
  const passes = new Map<string, PublicPass>();
  const opened: string[] = [];
  let pendingFailure: Error | null = null;
  return {
    __opened: opened,
    __add(token, pass) {
      const full: PublicPass = {
        id: 'CEB-VND-2026-0418',
        fullName: 'Alpha Testvendor',
        associationName: 'TEST VENDORS ASSOCIATION',
        businessType: 'DRY GOODS',
        expiryDate: '2027-11-24',
        status: 'valid',
        photo: null,
        ...pass,
      };
      passes.set(token, full);
      return full;
    },
    __failNext(error) {
      pendingFailure = error;
    },
    __reset() {
      passes.clear();
      opened.length = 0;
      pendingFailure = null;
    },
    async open(token) {
      opened.push(token);
      const failure = pendingFailure;
      pendingFailure = null;
      if (failure) throw failure;
      return passes.get(token) ?? null;
    },
  };
}
