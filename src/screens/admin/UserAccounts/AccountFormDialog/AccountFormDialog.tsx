import { useRef, useState } from 'react';
import { View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Dialog } from '@packages/ui/Dialog';
import { TextField } from '@packages/ui/TextField';
import { useBreakpoint } from '@packages/responsive';

import { useCreateAccount, useUpdateAccount } from '@/hooks/use-accounts';
import { AccountsError, ACCOUNTS_ERROR_MESSAGES, type Account, type AccountRole, type AccountWithActivation } from '@/services';
import { cleanName, validateAccountForm, type AccountFormErrors } from '@/utils/account-form';
import type { AccountScope } from '@/utils/account-scope';
import { expandRoles, sortRoles } from '@/utils/roles';

import { ActivationPanel } from '../ActivationPanel';
import { RoleChecklist } from '../RoleChecklist';
import { styles } from './styles';

export const CREATE_TITLE = 'New account';

export type AccountFormDialogProps = {
  visible: boolean;
  /** null: create a new account; otherwise edit this one. */
  account: Account | null;
  origin: string | null;
  /** The viewer's scope (what the role checklist lets it tick). */
  scope: AccountScope;
  /** Editing the viewer's own account: its Admin / Super Admin boxes are locked. */
  lockTiers?: boolean;
  onClose: () => void;
  /** After an edit is saved (the list shows a notice). */
  onSaved?: (account: Account) => void;
};

/**
 * Create / edit an account. Create then switches the same dialog to the activation panel (the
 * token is shown only there). Server field errors show inline and the entered values are kept.
 */
export function AccountFormDialog({ visible, account, origin, scope, lockTiers, onClose, onSaved }: AccountFormDialogProps) {
  const { isFormTwoCol } = useBreakpoint();
  const create = useCreateAccount();
  const update = useUpdateAccount();
  const editing = account !== null;
  const [name, setName] = useState(account?.name ?? '');
  const [email, setEmail] = useState(account?.email ?? '');
  const [roles, setRoles] = useState<AccountRole[]>(account ? sortRoles(account.roles) : []);
  const [errors, setErrors] = useState<AccountFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<AccountWithActivation | null>(null);
  const inFlight = useRef(false);
  const busy = create.isPending || update.isPending;

  const submit = async () => {
    if (inFlight.current) return;
    const found = validateAccountForm({ name, email, roles });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    inFlight.current = true;
    setFormError(null);
    // The full role set, expanded like the server does (all six when Super Admin is ticked).
    const payloadRoles = expandRoles(roles);
    try {
      if (account) {
        const saved = await update.mutateAsync({ uid: account.uid, input: { name: cleanName(name), roles: payloadRoles } });
        onSaved?.(saved);
        onClose();
      } else {
        setCreated(await create.mutateAsync({ name: cleanName(name), email: email.trim(), roles: payloadRoles }));
      }
    } catch (error) {
      if (error instanceof AccountsError && error.fieldErrors && Object.keys(error.fieldErrors).length > 0) {
        const { name: n, email: e, roles: r } = error.fieldErrors;
        setErrors({ name: n, email: e, roles: r });
      } else {
        setFormError(error instanceof AccountsError ? error.message : ACCOUNTS_ERROR_MESSAGES.unknown);
      }
    } finally {
      inFlight.current = false;
    }
  };

  if (created) {
    return (
      <Dialog
        visible={visible}
        title={`Activation for ${created.account.name}`}
        onRequestClose={onClose}
        fullScreen={!isFormTwoCol}
        testID="account-dialog"
        footer={
          <View style={styles.footer}>
            <Button label="Done" onPress={onClose} testID="activation-done" />
          </View>
        }>
        <Banner variant="success" message={`${created.account.name}'s account was created. Share the activation now.`} />
        <ActivationPanel
          name={created.account.name}
          email={created.account.email}
          roles={created.account.roles}
          activation={created.activation}
          origin={origin}
        />
      </Dialog>
    );
  }

  return (
    <Dialog
      visible={visible}
      title={editing ? `Edit ${account.name}` : CREATE_TITLE}
      onRequestClose={onClose}
      fullScreen={!isFormTwoCol}
      testID="account-dialog"
      footer={
        <View style={styles.footer}>
          <Button label="Cancel" variant="text" onPress={onClose} disabled={busy} />
          <Button
            label={editing ? 'Save changes' : 'Create account'}
            loadingLabel="Saving"
            icon={editing ? 'check' : 'person-add'}
            loading={busy}
            onPress={() => void submit()}
            testID="account-save"
          />
        </View>
      }>
      <View style={styles.form}>
        {formError ? <Banner variant="error" message={formError} testID="account-form-error" /> : null}
        <TextField
          label="Full name"
          value={name}
          onChangeText={(v) => {
            setName(v);
            if (errors.name) setErrors((e) => ({ ...e, name: undefined }));
          }}
          error={errors.name}
          autoCapitalize="words"
          autoComplete="off"
          editable={!busy}
          testID="account-name"
        />
        <TextField
          label="Email"
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            if (errors.email) setErrors((e) => ({ ...e, email: undefined }));
          }}
          error={errors.email}
          helperText={editing ? 'The email cannot be changed.' : 'The person signs in with this email.'}
          editable={!editing && !busy}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          keyboardType="email-address"
          inputMode="email"
          testID="account-email"
        />
        <RoleChecklist
          value={roles}
          onChange={(next) => {
            setRoles(next);
            if (errors.roles) setErrors((e) => ({ ...e, roles: undefined }));
          }}
          error={errors.roles}
          disabled={busy}
          scope={scope}
          lockTiers={lockTiers}
        />
      </View>
    </Dialog>
  );
}
