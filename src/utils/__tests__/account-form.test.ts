import { filterAccounts } from '@/utils/account-search';
import { ACCOUNT_FORM_MESSAGES, cleanName, validateAccountForm } from '@/utils/account-form';
import { formatManilaDateTime } from '@/utils/dates';

describe('validateAccountForm', () => {
  it('requires a 2–80 character name, a valid email and a role', () => {
    expect(validateAccountForm({ name: '', email: '', roles: [] })).toEqual({
      name: ACCOUNT_FORM_MESSAGES.nameRequired,
      email: ACCOUNT_FORM_MESSAGES.emailRequired,
      roles: ACCOUNT_FORM_MESSAGES.rolesRequired,
    });
    expect(validateAccountForm({ name: 'Q', email: 'not-an-email', roles: ['ccto'] })).toEqual({
      name: ACCOUNT_FORM_MESSAGES.nameLength,
      email: ACCOUNT_FORM_MESSAGES.emailFormat,
    });
    expect(validateAccountForm({ name: ' QA  Sweeper ', email: 'qa@example.test', roles: ['streetSweeper'] })).toEqual({});
    expect(cleanName(' QA  Sweeper ')).toBe('QA Sweeper');
  });

  it('an Admin needs a module; a Super Admin does not (Amendment A)', () => {
    const base = { name: 'QA Admin', email: 'qa@example.test' };
    expect(validateAccountForm({ ...base, roles: ['admin'] })).toEqual({ roles: ACCOUNT_FORM_MESSAGES.adminNeedsModule });
    expect(ACCOUNT_FORM_MESSAGES.adminNeedsModule).toBe('Select at least one module for this admin');
    expect(validateAccountForm({ ...base, roles: ['admin', 'ccto'] })).toEqual({});
    expect(validateAccountForm({ ...base, roles: ['admin', 'superAdmin'] })).toEqual({});
  });
});

describe('filterAccounts (UA21)', () => {
  const accounts = [
    { name: 'Alpha Pending', email: 'alpha.pending@example.test' },
    { name: 'Charlie Sweeper', email: 'sweeper@example.test' },
  ];

  it('matches name or email, case-insensitively, every word', () => {
    expect(filterAccounts(accounts, 'ALPHA')).toEqual([accounts[0]]);
    expect(filterAccounts(accounts, 'sweeper@')).toEqual([accounts[1]]);
    expect(filterAccounts(accounts, 'charlie example')).toEqual([accounts[1]]);
    expect(filterAccounts(accounts, '  ')).toBe(accounts);
    expect(filterAccounts(accounts, 'zulu')).toEqual([]);
  });
});

describe('formatManilaDateTime', () => {
  it('formats in Asia/Manila (UTC+8)', () => {
    expect(formatManilaDateTime('2026-11-30T01:05:00.000Z')).toBe('Nov 30, 2026, 9:05 AM');
    expect(formatManilaDateTime('2026-11-30T16:30:00.000Z')).toBe('Dec 01, 2026, 12:30 AM');
    expect(formatManilaDateTime('2026-11-30T04:00:00.000Z')).toBe('Nov 30, 2026, 12:00 PM');
    expect(formatManilaDateTime('nope')).toBeNull();
  });
});
