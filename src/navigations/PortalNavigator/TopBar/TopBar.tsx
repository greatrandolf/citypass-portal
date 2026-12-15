import { Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { Icon } from '@packages/ui/Icon';
import { useBreakpoint } from '@packages/responsive';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useVendorsQuery } from '@/hooks/use-vendors';
import { toIdCardData, useVendorWorkspace } from '@/hooks/use-vendor-workspace';
import { ALL_ASSOCIATIONS } from '@/utils/association-filter';
import { selectedForPrint } from '@/utils/vendor-search';
import { ALL_STATUSES } from '@/utils/vendor-status-filter';

import { AccountMenu } from '../AccountMenu';
import { styles } from './styles';

/** `vendors`: Import / Export (registration page). `sweepers`: the disabled roster and print actions. */
export type TopBarActions = 'vendors' | 'sweepers' | null;

export type TopBarProps = {
  /** Page actions; defaults to none. */
  actions?: TopBarActions;
  /** Alias for `actions="vendors"`: Import / Export on the registration page (Import: web portal only). */
  showActions?: boolean;
  /** First breadcrumb segment. */
  office?: string;
  /** Last breadcrumb segment; defaults to the Vendor Management System. */
  section?: string;
};

export function TopBar({
  actions: actionsProp,
  showActions: showActionsProp,
  office = 'Office of the City Market Administrator',
  section = 'Vendor Management System',
}: TopBarProps) {
  const actions: TopBarActions = actionsProp ?? (showActionsProp ? 'vendors' : null);
  const showActions = actions === 'vendors';
  const showSweeperActions = actions === 'sweepers';
  const theme = useTheme();
  // Below the sidebar breakpoint the account menu lives in the app bar instead.
  const { isFormTwoCol, hasSidebar } = useBreakpoint();
  const { canImport, importFile, isImporting, importLabel, selectedIds, queueSearch, queueAssociation, queueStatus, printCards, isPrinting } =
    useVendorWorkspace();
  const vendors = useVendorsQuery();
  // Export only the selected vendors the queue shows (association and status filters + search), as Print Selected does.
  const selected = selectedForPrint(vendors.data, selectedIds, queueSearch, queueAssociation, queueStatus);
  const associationActive = queueAssociation !== ALL_ASSOCIATIONS || queueStatus !== ALL_STATUSES;

  return (
    <View
      style={[
        styles.root,
        !isFormTwoCol && styles.compact,
        { backgroundColor: theme.surfaceContainerLowest, borderBottomColor: theme.outlineVariant },
      ]}>
      <View
        style={styles.breadcrumb}
        accessibilityRole="text"
        accessibilityLabel={`${office} / ${section}`}>
        <Icon name="account-balance" size={18} color={theme.primary} />
        <Text style={[Typography.labelMd, { color: theme.onSurface }]}>{office}</Text>
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>/</Text>
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{section}</Text>
      </View>
      {showActions || showSweeperActions || hasSidebar ? (
        <View style={[styles.actions, hasSidebar && styles.actionsWide]} testID="topbar-actions">
          {showActions ? (
            <>
              {canImport ? (
                <Button
                  label="Import Google XLS"
                  loadingLabel={importLabel}
                  variant="secondary"
                  icon="upload-file"
                  loading={isImporting}
                  onPress={importFile}
                />
              ) : null}
              <Button
                label="Export Print Batch"
                variant="outline"
                icon="download"
                disabled={selected.length === 0 || isPrinting}
                accessibilityHint={
                  selected.length > 0
                    ? undefined
                    : (associationActive || queueSearch.trim()) && selectedIds.size > 0
                      ? associationActive
                        ? 'The selected vendors are hidden by the filters'
                        : 'The selected vendors are hidden by the search'
                      : 'Select vendors in the batch queue first'
                }
                onPress={() => void printCards(selected.map(toIdCardData), 'export')}
              />
            </>
          ) : null}
          {showSweeperActions ? (
            <>
              {/* Not built yet (plan decision 5): drawn as in the design, disabled and marked coming soon. */}
              <Button
                label="Import Roster XLS"
                variant="secondary"
                icon="upload-file"
                disabled
                accessibilityLabel="Import Roster XLS, coming soon"
              />
              <Button
                label="Print District 2 IDs"
                variant="primary"
                icon="print"
                disabled
                accessibilityLabel="Print District 2 IDs, coming soon"
              />
            </>
          ) : null}
          {hasSidebar ? <AccountMenu variant="full" testID="topbar-account-menu" /> : null}
        </View>
      ) : null}
    </View>
  );
}
