/** Typed `httpsCallable` wrapper for the CityPass functions (region asia-southeast1). */
import { httpsCallable } from 'firebase/functions';

import type { CallableContract, CallableName } from './dto';
import { getCallableFunctions } from './sdk';

export type CallFn = <N extends CallableName>(
  name: N,
  ...data: CallableContract[N]['req'] extends void ? [] : [CallableContract[N]['req']]
) => Promise<CallableContract[N]['res']>;

/**
 * Client timeouts (ms) for callables that can run longer than the SDK default of 70 s. Each must
 * stay above the function's server `timeoutSeconds`, or the client gives up while the server still
 * commits. `importVendors` runs up to its 300 s limit under contention. Callables not listed keep
 * the 70 s default (issueVendor: ~30 s worst case, 60 s server limit).
 */
export const CALLABLE_TIMEOUT_MS: Partial<Record<CallableName, number>> = {
  importVendors: 310_000,
};

export const callFunction: CallFn = async (name, ...data) => {
  const timeout = CALLABLE_TIMEOUT_MS[name];
  const fn = httpsCallable<unknown, CallableContract[typeof name]['res']>(
    getCallableFunctions(),
    name,
    timeout === undefined ? {} : { timeout },
  );
  const result = await fn(data[0]);
  return result.data;
};
