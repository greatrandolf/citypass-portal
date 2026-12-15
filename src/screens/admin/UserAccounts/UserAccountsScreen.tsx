import { useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Dialog } from '@packages/ui/Dialog';
import { SearchField } from '@packages/ui/SearchField';
import { useBreakpoint } from '@packages/responsive';

import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useAccountsQuery, useRegenerateActivation, useSetAccountActive } from '@/hooks/use-accounts';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { AccountsError, ACCOUNTS_ERROR_MESSAGES, portalOrigin, type Account, type AccountWithActivation } from '@/services';
import { scopeOf, visibleGrantableRoles, type AccountScope } from '@/utils/account-scope';
import { filterAccounts } from '@/utils/account-search';
import { activationModeFor } from '@/utils/activation-mode';

import { AccountFormDialog } from './AccountFormDialog';
import { AccountRow } from './AccountRow';
import { ActivationPanel } from './ActivationPanel';
import { ConfirmDialog } from './ConfirmDialog';
import { styles } from './styles';

export const EMPTY_ACCOUNTS_TEXT = 'No accounts yet';
export const REGENERATE_CONFIRM_TEXT = 'The current link will stop working.';
export const LOAD_ERROR_TEXT = 'The accounts could not be loaded.';
export const NO_MODULES_TO_ASSIGN_TEXT = 'You have no modules to assign';

/** A viewer without a scope never reaches this screen (route guard); this only keeps types total. */
const NO_SCOPE: AccountScope = { tier: 'admin', modules: [] };

type Confirm = { kind: 'regenerate' | 'deactivate'; account: Account };
type Notice = { variant: 'success' | 'error'; message: string };

/** Portal-only accounts get a link and no QR code (see ActivationPanel). */
export function regenerateMessage(account: Pick<Account, 'name' | 'roles'>): string {
  return activationModeFor(account.roles) === 'web'
    ? `${REGENERATE_CONFIRM_TEXT} A new single-use link valid for 24 hours will be created for ${account.name}.`
    : `${REGENERATE_CONFIRM_TEXT} A new single-use link and QR code valid for 24 hours will be created for ${account.name}.`;
}

function errorText(error: unknown): string {
  return error instanceof AccountsError ? error.message : ACCOUNTS_ERROR_MESSAGES.unknown;
}

/**
 * Super Admins and scoped Admins: list, search, create/edit, activation links, and
 * deactivate/reactivate. The list is what the server returns for the viewer's scope; the scope here
 * only decides which role boxes are enabled and whether New account is available.
 */
export function UserAccountsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isFormTwoCol } = useBreakpoint();
  const { session } = useAuth();
  const accounts = useAccountsQuery();
  const regenerate = useRegenerateActivation();
  const setActive = useSetAccountActive();
  const [search, setSearch] = useState('');
  // `{ account: null }` = create. The dialog unmounts on close, so its fields start fresh each time.
  const [form, setForm] = useState<{ account: Account | null } | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [activation, setActivation] = useState<AccountWithActivation | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const origin = useMemo(() => portalOrigin(), []);

  const visible = useMemo(() => filterAccounts(accounts.data ?? [], search), [accounts.data, search]);
  const selfId = session?.officer.id;
  const scope = scopeOf(session?.roles) ?? NO_SCOPE;
  // Only roles the portal shows count: an Admin whose modules are all hidden has nothing to assign.
  const canCreate = visibleGrantableRoles(scope).length > 0;

  const openForm = (account: Account | null) => setForm({ account });
  const closeConfirm = () => {
    setConfirm(null);
    setConfirmError(null);
  };

  const runConfirm = async () => {
    if (!confirm) return;
    setConfirmError(null);
    try {
      if (confirm.kind === 'regenerate') {
        const result = await regenerate.mutateAsync(confirm.account.uid);
        closeConfirm();
        setActivation(result);
      } else {
        await setActive.mutateAsync({ uid: confirm.account.uid, active: false });
        closeConfirm();
        setNotice({ variant: 'success', message: `${confirm.account.name} was deactivated.` });
      }
    } catch (error) {
      setConfirmError(errorText(error));
    }
  };

  const reactivate = async (account: Account) => {
    setNotice(null);
    try {
      await setActive.mutateAsync({ uid: account.uid, active: true });
      setNotice({ variant: 'success', message: `${account.name} was reactivated. Regenerate the activation if they need a new password or PIN.` });
    } catch (error) {
      setNotice({ variant: 'error', message: errorText(error) });
    }
  };

  let list: ReactNode;
  if (accounts.isPending) {
    list = (
      <View style={styles.state} accessible accessibilityRole="progressbar" accessibilityState={{ busy: true }} accessibilityLabel="Loading accounts">
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  } else if (accounts.isError) {
    list = (
      <View style={styles.stateBox}>
        <Banner variant="error" message={`${LOAD_ERROR_TEXT} ${errorText(accounts.error)}`} testID="accounts-error" />
        <Button label="Retry" icon="refresh" variant="secondary" onPress={() => void accounts.refetch()} />
      </View>
    );
  } else if (accounts.data.length === 0) {
    list = (
      <View style={styles.state} testID="accounts-empty">
        <Text style={[Typography.titleMd, { color: theme.onSurface }]}>{EMPTY_ACCOUNTS_TEXT}</Text>
        <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>
          Create an account to give a staff member access.
        </Text>
      </View>
    );
  } else if (visible.length === 0) {
    list = (
      <View style={styles.state} testID="accounts-no-match">
        <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>
          {`No accounts match "${search.trim()}".`}
        </Text>
      </View>
    );
  } else {
    list = (
      <View style={styles.list} accessibilityLabel="Accounts" role="list">
        {visible.map((account) => (
          <AccountRow
            key={account.uid}
            account={account}
            isSelf={account.uid === selfId}
            onEdit={() => openForm(account)}
            onRegenerate={() => setConfirm({ kind: 'regenerate', account })}
            onSetActive={(active) => (active ? void reactivate(account) : setConfirm({ kind: 'deactivate', account }))}
          />
        ))}
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[isFormTwoCol ? styles.content : styles.contentCompact, { paddingBottom: insets.bottom + 24 }]}
      keyboardShouldPersistTaps="handled">
      <DocumentTitle title="User Accounts" />
      <View style={styles.page}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text accessibilityRole="header" style={[isFormTwoCol ? Typography.displayMd : Typography.displayMdMobile, { color: theme.onSurface }]}>
              User Accounts
            </Text>
            <Text style={[Typography.bodyLg, { color: theme.onSurfaceVariant }]}>
              Create staff accounts, choose their roles, and share activation links.
            </Text>
          </View>
          <View style={styles.headerAction}>
            <Button label="New account" icon="person-add" onPress={() => openForm(null)} disabled={!canCreate} testID="new-account" />
            {canCreate ? null : (
              <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]} testID="new-account-hint">
                {NO_MODULES_TO_ASSIGN_TEXT}
              </Text>
            )}
          </View>
        </View>

        {notice ? <Banner variant={notice.variant} message={notice.message} onDismiss={() => setNotice(null)} testID="accounts-notice" /> : null}

        <SearchField value={search} onChangeText={setSearch} label="Search accounts" placeholder="Search by name or email" />
        {list}
      </View>

      {form ? (
        <AccountFormDialog
          visible
          account={form.account}
          origin={origin}
          scope={scope}
          lockTiers={form.account !== null && form.account.uid === selfId}
          onClose={() => setForm(null)}
          onSaved={(a) => setNotice({ variant: 'success', message: `${a.name} was saved.` })}
        />
      ) : null}

      <ConfirmDialog
        visible={confirm !== null}
        title={confirm?.kind === 'regenerate' ? 'Regenerate activation?' : `Deactivate ${confirm?.account.name ?? ''}?`}
        message={
          confirm?.kind === 'regenerate'
            ? regenerateMessage(confirm.account)
            : `${confirm?.account.name ?? ''} will be signed out and can't sign in to the portal or the Verifier until reactivated. Their phone PIN stops working.`
        }
        confirmLabel={confirm?.kind === 'regenerate' ? 'Regenerate' : 'Deactivate'}
        busy={regenerate.isPending || setActive.isPending}
        error={confirmError}
        onConfirm={() => void runConfirm()}
        onCancel={closeConfirm}
        testID="confirm-dialog"
      />

      {activation ? (
        <Dialog
          visible
          title={`Activation for ${activation.account.name}`}
          onRequestClose={() => setActivation(null)}
          fullScreen={!isFormTwoCol}
          testID="activation-dialog"
          footer={
            <View style={styles.dialogFooter}>
              <Button label="Done" onPress={() => setActivation(null)} testID="activation-done" />
            </View>
          }>
          <ActivationPanel
            name={activation.account.name}
            email={activation.account.email}
            roles={activation.account.roles}
            activation={activation.activation}
            origin={origin}
          />
        </Dialog>
      ) : null}
    </ScrollView>
  );
}
