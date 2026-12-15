import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Checkbox, type CheckboxValue } from '@packages/ui/Checkbox';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { AccountRole, ModuleRole } from '@/services';
import type { AccountScope } from '@/utils/account-scope';
import { ACCOUNT_ROLES } from '@/services/auth';
import {
  expandRoles,
  isRoleVisible,
  roleTreeState,
  sortRoles,
  toggleRole,
  toggleVendorParent,
  VENDOR_ROLES,
  visibleChecklistModules,
} from '@/utils/roles';

import { styles } from './styles';

export const SUPER_ADMIN_CAPTION = 'Super Admins have every module and can manage all accounts.';
export const ADMIN_SUPER_ONLY_HINT = 'Only a Super Admin can grant Admin';
export const OUT_OF_ACCESS_HINT = 'Not in your access';
export const OWN_TIERS_HINT = "You can't change your own administration access.";
export const NO_VISIBLE_MODULES_HINT = 'You have no visible modules to assign.';

export type RoleChecklistProps = {
  /** The account's full role set (every role for a Super Admin). */
  value: readonly AccountRole[];
  onChange: (roles: AccountRole[]) => void;
  /** The viewer's scope: what it may tick. */
  scope: AccountScope;
  /** The viewer's own row: Super Admin and Admin are locked. */
  lockTiers?: boolean;
  error?: string;
  disabled?: boolean;
};

/**
 * The role tree:
 *   Administration → Super Admin (Super Admin viewers only), Admin
 *   Vendor Management (tri-state parent of Inspector, Credit Investigation Location and Officer),
 *   Street Sweepers, CCTO Personnel
 * Street Sweepers and CCTO Personnel are listed only while their module is on (`@/constants/modules`);
 * a hidden role the account already has stays in `value` and is saved unchanged.
 * Ticking Super Admin checks and locks every other box; unticking restores the earlier selection.
 * Boxes outside the viewer's scope are disabled with a hint. The server re-checks everything.
 */
export function RoleChecklist({ value, onChange, scope, lockTiers, error, disabled }: RoleChecklistProps) {
  const theme = useTheme();
  // The selection before Super Admin was ticked in this dialog session (restored on untick).
  const [beforeSuper, setBeforeSuper] = useState<AccountRole[] | null>(null);
  const isSuperViewer = scope.tier === 'super';
  const superOn = value.includes('superAdmin');
  const has = (role: AccountRole) => value.includes(role);
  const moduleEnabled = (role: ModuleRole) => isSuperViewer || scope.modules.includes(role);
  const enabledVendor = VENDOR_ROLES.filter(moduleEnabled);
  // A scoped Admin whose modules are all hidden (e.g. a street sweeper Admin) can tick nothing.
  const noVisibleModules = !isSuperViewer && !visibleChecklistModules().some(moduleEnabled);

  const set = (role: AccountRole) => (checked: boolean) => onChange(toggleRole(value, role, checked));
  const setSuper = (checked: boolean) => {
    if (checked) {
      setBeforeSuper(sortRoles(value));
      onChange(expandRoles(['superAdmin']));
    } else {
      // An account loaded as Super Admin has no earlier selection: keep every other box checked.
      onChange(beforeSuper ?? ACCOUNT_ROLES.filter((r) => r !== 'superAdmin'));
      setBeforeSuper(null);
    }
  };

  const tierLocked = !!lockTiers;
  const adminHint = tierLocked ? undefined : !isSuperViewer ? ADMIN_SUPER_ONLY_HINT : undefined;
  const lockedBySuper = superOn;
  const moduleHint = (role: ModuleRole) => (moduleEnabled(role) ? undefined : OUT_OF_ACCESS_HINT);

  return (
    <View style={styles.root} accessibilityLabel="Roles" role="group">
      <Text style={[Typography.labelMd, { color: theme.onSurface }]} accessibilityElementsHidden importantForAccessibility="no">
        Roles
      </Text>

      <Text style={[Typography.labelSm, styles.group, { color: theme.onSurfaceVariant }]} testID="role-group-administration">
        Administration
      </Text>
      <View style={styles.children}>
        {isSuperViewer ? (
          <Row
            label="Super Admin"
            checked={superOn}
            onChange={setSuper}
            disabled={disabled || tierLocked}
            testID="role-super-admin"
          />
        ) : null}
        <Row
          label="Admin"
          checked={has('admin')}
          onChange={set('admin')}
          disabled={disabled || tierLocked || !isSuperViewer || lockedBySuper}
          hint={adminHint}
          testID="role-admin"
        />
        {tierLocked ? <Hint text={OWN_TIERS_HINT} testID="role-own-tiers-hint" /> : null}
        {superOn ? <Hint text={SUPER_ADMIN_CAPTION} testID="role-super-caption" /> : null}
      </View>

      <Row
        label="Vendor Management"
        checked={roleTreeState(value)}
        onChange={(c) => onChange(toggleVendorParent(value, c, enabledVendor))}
        disabled={disabled || lockedBySuper || enabledVendor.length === 0}
        testID="role-vendor-management"
      />
      <View style={styles.children}>
        <Row
          label="Inspector"
          checked={has('inspector')}
          onChange={set('inspector')}
          disabled={disabled || lockedBySuper || !moduleEnabled('inspector')}
          hint={moduleHint('inspector')}
          testID="role-inspector"
        />
        <Row
          label="Credit Investigation Location"
          checked={has('ciLocation')}
          onChange={set('ciLocation')}
          disabled={disabled || lockedBySuper || !moduleEnabled('ciLocation')}
          hint={moduleHint('ciLocation')}
          testID="role-ci-location"
        />
        <Row
          label="Officer"
          checked={has('officer')}
          onChange={set('officer')}
          disabled={disabled || lockedBySuper || !moduleEnabled('officer')}
          hint={moduleHint('officer')}
          testID="role-officer"
        />
      </View>
      {isRoleVisible('streetSweeper') ? (
        <Row
          label="Street Sweepers"
          checked={has('streetSweeper')}
          onChange={set('streetSweeper')}
          disabled={disabled || lockedBySuper || !moduleEnabled('streetSweeper')}
          hint={moduleHint('streetSweeper')}
          testID="role-street-sweeper"
        />
      ) : null}
      {isRoleVisible('ccto') ? (
        <Row
          label="CCTO Personnel"
          checked={has('ccto')}
          onChange={set('ccto')}
          disabled={disabled || lockedBySuper || !moduleEnabled('ccto')}
          hint={moduleHint('ccto')}
          testID="role-ccto"
        />
      ) : null}
      {noVisibleModules ? <Hint text={NO_VISIBLE_MODULES_HINT} testID="role-no-visible-modules-hint" /> : null}
      {error ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[Typography.labelMd, { color: theme.error }]} testID="roles-error">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function Hint({ text, testID }: { text: string; testID: string }) {
  const theme = useTheme();
  return (
    <Text style={[Typography.labelSm, styles.hint, { color: theme.onSurfaceVariant }]} testID={testID}>
      {text}
    </Text>
  );
}

type RowProps = {
  label: string;
  checked: CheckboxValue;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  hint?: string;
  testID: string;
};

function Row({ label, checked, onChange, disabled, hint, testID }: RowProps) {
  const theme = useTheme();
  return (
    <View>
      <View style={styles.row}>
        <Checkbox label={label} checked={checked} onChange={onChange} disabled={disabled} testID={testID} />
        {/* The visible text toggles too; the checkbox carries the accessible name. */}
        <Pressable
          onPress={() => onChange(checked !== true)}
          disabled={disabled}
          accessible={false}
          importantForAccessibility="no"
          style={styles.labelHit}>
          <Text style={[Typography.bodyMd, { color: disabled ? theme.onSurfaceVariant : theme.onSurface }]}>{label}</Text>
        </Pressable>
      </View>
      {hint ? <Hint text={hint} testID={`${testID}-hint`} /> : null}
    </View>
  );
}
