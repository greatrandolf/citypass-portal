/** Client-side account search (the list is small and fetched once). Pure. */
import type { AccountStatusDto } from '@/services/firebase/dto';

type Searchable = { name: string; email: string };

/** Accounts whose name or email contains every word of `query`, case-insensitively. */
export function filterAccounts<T extends Searchable>(accounts: readonly T[], query: string): readonly T[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return accounts;
  return accounts.filter((a) => {
    const text = `${a.name} ${a.email}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

export const STATUS_LABELS: Record<AccountStatusDto, string> = {
  pending: 'Pending activation',
  'activation-expired': 'Activation expired',
  active: 'Active',
  deactivated: 'Deactivated',
};
