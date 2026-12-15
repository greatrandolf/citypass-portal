/** TEST-ONLY ShareService (replaces the browser's Web Share API in Jest). Unsupported by default. */
import type { ShareData, ShareOutcome, ShareService } from '@/services/web-share';

export type FakeShare = ShareService & {
  /** Every `share` call, in order. */
  shared: ShareData[];
  /** Whether the "browser" supports sharing (false by default, like Firefox desktop or native). */
  __setSupported(supported: boolean): void;
  /** The next `share` call resolves with `outcome` instead of `shared`. */
  __resultNext(outcome: ShareOutcome): void;
  __reset(): void;
};

export function createFakeShare(): FakeShare {
  let supported = false;
  let next: ShareOutcome | null = null;
  const shared: ShareData[] = [];
  return {
    shared,
    __setSupported(value) {
      supported = value;
    },
    __resultNext(outcome) {
      next = outcome;
    },
    __reset() {
      supported = false;
      next = null;
      shared.length = 0;
    },
    canShare: jest.fn(() => supported),
    share: jest.fn(async (data: ShareData) => {
      shared.push(data);
      const outcome = next ?? 'shared';
      next = null;
      return outcome;
    }),
  };
}
