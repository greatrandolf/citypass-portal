import { Text, View } from 'react-native';

import { Badge, type BadgeVariant } from '@packages/ui/Badge';
import { Button } from '@packages/ui/Button';
import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Account, AccountStatus } from '@/services';
import { STATUS_LABELS } from '@/utils/account-search';
import { displayRoles, ROLE_LABELS } from '@/utils/roles';

import { styles } from './styles';

/** An account whose only roles are hidden modules (or none): one neutral badge instead of none. */
export const NO_PORTAL_ROLE_LABEL = 'No portal role';

const STATUS_VARIANTS: Record<AccountStatus, BadgeVariant> = {
  pending: 'warning',
  'activation-expired': 'error',
  active: 'success',
  deactivated: 'neutral',
};

export type AccountRowProps = {
  account: Account;
  /** The signed-in admin's own row: no Deactivate action. */
  isSelf: boolean;
  onEdit: () => void;
  onRegenerate: () => void;
  onSetActive: (active: boolean) => void;
};

/** One account: name, email, role badges, status pill, enrolled phone, and its actions. */
export function AccountRow({ account, isSelf, onEdit, onRegenerate, onSetActive }: AccountRowProps) {
  const theme = useTheme();
  const device = account.enrolledDevice;
  const roles = displayRoles(account.roles);
  return (
    <View
      style={[styles.root, { backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant }]}
      testID={`account-row-${account.uid}`}>
      <View style={styles.main}>
        <View style={styles.titleRow}>
          <Text style={[Typography.titleMd, styles.name, { color: theme.onSurface }]}>{account.name}</Text>
          <Badge
            label={STATUS_LABELS[account.status]}
            variant={STATUS_VARIANTS[account.status]}
            dot
            accessibilityLabel={`Status: ${STATUS_LABELS[account.status]}`}
            testID={`account-status-${account.uid}`}
          />
        </View>
        <Text style={[Typography.bodyMd, styles.email, { color: theme.onSurfaceVariant }]} selectable>
          {account.email}
        </Text>
        <View style={styles.badges}>
          {roles.length > 0 ? (
            roles.map((r) => <Badge key={r} label={ROLE_LABELS[r]} accessibilityLabel={`Role: ${ROLE_LABELS[r]}`} />)
          ) : (
            <Badge
              label={NO_PORTAL_ROLE_LABEL}
              variant="neutral"
              accessibilityLabel="Role: none in the portal"
              testID={`account-no-portal-role-${account.uid}`}
            />
          )}
        </View>
        {device ? (
          <View style={styles.device}>
            <Icon name="phone-android" size={16} color={theme.onSurfaceVariant} />
            <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>
              {device.status === 'locked' ? `${device.label} · PIN locked` : device.label}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.actions}>
        <Button label="Edit" size="sm" variant="secondary" icon="edit" onPress={onEdit} accessibilityLabel={`Edit ${account.name}`} />
        {account.active ? (
          <Button
            label="Regenerate activation"
            size="sm"
            variant="outline"
            icon="refresh"
            onPress={onRegenerate}
            accessibilityLabel={`Regenerate activation for ${account.name}`}
          />
        ) : null}
        {account.active ? (
          isSelf ? null : (
            <Button
              label="Deactivate"
              size="sm"
              variant="text"
              icon="person-off"
              onPress={() => onSetActive(false)}
              accessibilityLabel={`Deactivate ${account.name}`}
            />
          )
        ) : (
          <Button
            label="Reactivate"
            size="sm"
            variant="tonal"
            icon="person-check"
            onPress={() => onSetActive(true)}
            accessibilityLabel={`Reactivate ${account.name}`}
          />
        )}
      </View>
    </View>
  );
}
