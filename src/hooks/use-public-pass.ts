import { useCallback, useEffect, useState } from 'react';

import { publicPassService, type PublicPass } from '@/services';

export type PublicPassState =
  | { status: 'loading' | 'not-found' | 'error'; pass?: undefined }
  | { status: 'ok'; pass: PublicPass };

/**
 * The vendor a card's QR token opens. Deliberately outside the query cache, like
 * `useCheckActivation`: `AuthProvider` clears that cache while the visitor is signed out. A result is
 * only used for the token and attempt it was loaded for, so a second link never shows the first vendor.
 */
export function usePublicPass(token: string | null): PublicPassState & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [done, setDone] = useState<{ key: string; state: PublicPassState } | null>(null);
  const key = `${token ?? ''}#${attempt}`;

  useEffect(() => {
    if (!token) return;
    let alive = true;
    const finish = (state: PublicPassState) => alive && setDone({ key, state });
    publicPassService.open(token).then(
      (pass) => finish(pass ? { status: 'ok', pass } : { status: 'not-found' }),
      () => finish({ status: 'error' }),
    );
    return () => {
      alive = false;
    };
  }, [token, key]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  if (!token) return { status: 'not-found', retry };
  return { ...(done?.key === key ? done.state : { status: 'loading' }), retry };
}
