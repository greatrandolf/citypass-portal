/** User Accounts data hooks (TanStack Query) over `accountsService`, plus the web activation calls. */
import { useCallback, useEffect, useState } from 'react';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@packages/tanstack/query';

import { accountsService, type Account, type AccountUpdateInput, type ActivationPreview, type NewAccountInput } from '@/services';

export const accountKeys = {
  all: ['accounts'] as const,
  list: () => [...accountKeys.all, 'list'] as const,
};

/** Every account (fetched once, filtered on the client). Pass `enabled: false` for non-admins. */
export function useAccountsQuery(enabled = true) {
  return useQuery({ queryKey: accountKeys.list(), queryFn: () => accountsService.list(), enabled });
}

/** Puts a changed account into the cached list (sorted by name), then refetches in the background. */
function storeAccount(client: QueryClient, account: Account) {
  client.setQueryData<Account[]>(accountKeys.list(), (current) => {
    if (!current) return current;
    const others = current.filter((a) => a.uid !== account.uid);
    return [...others, account].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  });
  void client.invalidateQueries({ queryKey: accountKeys.all });
}

export function useCreateAccount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: NewAccountInput) => accountsService.create(input),
    onSuccess: ({ account }) => storeAccount(client, account),
  });
}

export function useUpdateAccount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ uid, input }: { uid: string; input: AccountUpdateInput }) => accountsService.update(uid, input),
    onSuccess: (account) => storeAccount(client, account),
  });
}

export function useSetAccountActive() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ uid, active }: { uid: string; active: boolean }) => accountsService.setActive(uid, active),
    onSuccess: (account) => storeAccount(client, account),
  });
}

export function useRegenerateActivation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (uid: string) => accountsService.regenerateActivation(uid),
    onSuccess: ({ account }) => storeAccount(client, account),
  });
}

export type ActivationCheck =
  | { status: 'idle' | 'loading'; data?: undefined; error?: undefined }
  | { status: 'ok'; data: ActivationPreview; error?: undefined }
  | { status: 'error'; data?: undefined; error: unknown };

type CheckResult = { key: string; result: ActivationCheck };

/**
 * Read-only token check for the activation page. Deliberately outside the query cache: signing
 * out (which a signed-in visitor must do first) clears that cache, and the raw token should not
 * sit in it anyway. `retry` checks again (after a network error). A successful result is kept
 * while the check is paused (`enabled` false during the sign-in that follows the redemption).
 */
export function useCheckActivation(token: string | null, enabled = true): ActivationCheck & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [done, setDone] = useState<CheckResult | null>(null);
  const run = enabled && !!token;
  const key = `${token ?? ''}#${attempt}`;

  useEffect(() => {
    if (!run || !token) return;
    let alive = true;
    accountsService.checkActivation(token).then(
      (data) => alive && setDone({ key, result: { status: 'ok', data } }),
      (error: unknown) => alive && setDone({ key, result: { status: 'error', error } }),
    );
    return () => {
      alive = false;
    };
  }, [run, token, key]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const current = done?.key === key ? done.result : null;
  if (run) return { ...(current ?? { status: 'loading' }), retry };
  return { ...(current?.status === 'ok' ? current : { status: 'idle' }), retry };
}

export function useRedeemActivationWeb() {
  return useMutation({
    mutationFn: ({ token, password }: { token: string; password: string }) =>
      accountsService.redeemActivationWeb(token, password),
  });
}
