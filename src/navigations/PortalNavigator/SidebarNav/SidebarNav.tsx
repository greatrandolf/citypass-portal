import { router, usePathname, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { BrandMark } from '@packages/ui/BrandMark';
import { Icon, type IconName } from '@packages/ui/Icon';

import { MODULE_ENABLED } from '@/constants/modules';
import { Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { useVendorsQuery } from '@/hooks/use-vendors';
import { useVendorWorkspace } from '@/hooks/use-vendor-workspace';
import { hasRole } from '@/utils/roles';
import { onLinkPress, webHref } from '@/utils/web-link';

import { ariaCurrentPage } from '../a11y';
import { styles } from './styles';
import { isReportsPath, isSweeperPath, workflowGroupFor } from './workflow-group';

type Module = { key: string; title: string; subtitle: string; icon: IconName; href?: Href };

const VENDOR_MODULE: Module = {
  key: 'vendors',
  title: 'Vendor Management',
  subtitle: 'IDs, QR & XLS Print',
  icon: 'storefront',
  href: '/vendors',
};

export const STREET_SWEEPERS_MODULE: Module = {
  key: 'street-sweepers',
  title: 'Street Sweepers',
  subtitle: 'Assignment & QR',
  icon: 'cleaning-services',
  href: '/street-sweepers',
};

/** Listed for every role while the CCTO module is on (`@/constants/modules`); no screens yet. */
const CCTO_COMING_SOON: Module = { key: 'ccto', title: 'CCTO Personnel', subtitle: 'Digital ID & Validity', icon: 'badge' };

export type SidebarNavProps = {
  /** Called after a destination is chosen (the nav sheet closes itself). */
  onNavigate?: () => void;
  showBrand?: boolean;
};

export function SidebarNav({ onNavigate, showBrand = true }: SidebarNavProps) {
  const theme = useTheme();
  const pathname = usePathname();
  const { session } = useAuth();
  const { preview } = useVendorWorkspace();
  // Officers only: the query stays idle for everyone else (see useVendorsQuery).
  const vendors = useVendorsQuery();
  const passId = preview?.kind === 'vendor' ? preview.id : vendors.data?.[0]?.id;
  const isOfficer = hasRole(session?.roles, 'officer');
  // Modules a user cannot open are hidden (plan D1); only not-yet-built modules show "Coming soon".
  // Modules switched off in `@/constants/modules` are hidden for everyone.
  const isSweeperStaff = MODULE_ENABLED.streetSweeper && hasRole(session?.roles, 'streetSweeper');
  const modules = [
    ...(isOfficer ? [VENDOR_MODULE] : []),
    ...(isSweeperStaff ? [STREET_SWEEPERS_MODULE] : []),
    ...(MODULE_ENABLED.ccto ? [CCTO_COMING_SOON] : []),
  ];

  const isRegistration = pathname === '/vendors';
  // inspector-reports-log: /vendors/reports* is the Inspection Reports log, not a vendor pass.
  const isReports = isReportsPath(pathname);
  const isPassView = pathname.startsWith('/vendors/') && !isReports;
  const isVendorArea = isRegistration || isPassView || isReports;
  const isSweeperArea = isSweeperPath(pathname);
  // Amendment A3: one workflows group at a time (the current module's, else the landing module's).
  const workflows = workflowGroupFor(pathname, session?.roles);

  const go = (href: Href) => {
    onNavigate?.();
    router.navigate(href);
  };

  return (
    <View style={styles.root}>
      {showBrand ? (
        <View style={[styles.brand, { borderBottomColor: theme.outlineVariant }]}>
          <BrandMark size={40} />
          <View style={styles.brandText}>
            <Text accessibilityRole="header" style={[Typography.titleMdDisplay, { color: theme.primary }]}>
              CityPass Cebu
            </Text>
            <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>Cebu City Hall Portal</Text>
          </View>
        </View>
      ) : null}

      {modules.length > 0 ? (
        <View style={styles.group} accessibilityLabel="CityPass Modules" role="navigation">
          <Text style={[Typography.labelSm, styles.groupLabel, { color: theme.onSurfaceVariant }]}>Accreditation Modules</Text>
          {modules.map((m) => {
            // Only module pages make a module current (Settings and User Accounts are in the account menu).
            const active = (m.key === 'vendors' && isVendorArea) || (m.key === 'street-sweepers' && isSweeperArea);
            const enabled = !!m.href;
            const fg = active ? theme.onPrimary : theme.onSurfaceVariant;
            return (
              <Pressable
                key={m.key}
                accessibilityRole="link"
                accessibilityLabel={enabled ? m.title : `${m.title}, coming soon`}
                accessibilityState={{ selected: active, disabled: !enabled }}
                {...ariaCurrentPage(active)}
                disabled={!enabled}
                onPress={() => m.href && go(m.href)}
                style={({ pressed }) => [
                  styles.moduleItem,
                  active
                    ? { backgroundColor: theme.primary }
                    : pressed && enabled
                      ? { backgroundColor: theme.surfaceContainer }
                      : null,
                  !enabled && styles.disabled,
                ]}>
                <Icon name={m.icon} size={22} color={fg} />
                <View style={styles.moduleText}>
                  <Text style={[Typography.labelLg, { color: fg }]}>{m.title}</Text>
                  <Text style={[Typography.labelSm, { color: active ? theme.onPrimaryContainer : theme.onSurfaceVariant }]}>
                    {m.subtitle}
                  </Text>
                  {!enabled ? <ComingSoonChip /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {workflows === 'vendors' ? (
        <View style={[styles.subGroup, { borderTopColor: theme.outlineVariant }]} accessibilityLabel="Vendor Workflows" role="navigation">
          <Text style={[Typography.labelSm, styles.groupLabel, { color: theme.onSurfaceVariant }]}>Vendor Workflows</Text>
          <SubItem
            label="Registration & Issuance"
            icon="person-add"
            active={isRegistration}
            onPress={() => go('/vendors')}
          />
          <SubItem
            label="Profile & QR Pass View"
            icon="qr"
            active={isPassView}
            disabled={!passId}
            onPress={() => passId && go({ pathname: '/vendors/[id]', params: { id: passId } })}
          />
          <SubItem label="Inspection Reports" icon="report" active={isReports} href="/vendors/reports" onPress={() => go('/vendors/reports')} />
        </View>
      ) : null}

      {workflows === 'sweepers' ? (
        <View style={[styles.subGroup, { borderTopColor: theme.outlineVariant }]} accessibilityLabel="Sweeper Workflows" role="navigation">
          <Text style={[Typography.labelSm, styles.groupLabel, { color: theme.onSurfaceVariant }]}>Sweeper Workflows</Text>
          <SubItem label="Route Map" icon="map" active={pathname === '/street-sweepers'} onPress={() => go('/street-sweepers')} />
          <SubItem label="Cleaners" icon="badge" active={pathname === '/street-sweepers/cleaners'} onPress={() => go('/street-sweepers/cleaners')} />
          <SubItem
            label="Districts & Routes"
            icon="edit"
            active={pathname === '/street-sweepers/areas'}
            onPress={() => go('/street-sweepers/areas')}
          />
          <SubItem label="QR Field Verification" icon="qr-code-scanner" active={false} comingSoon onPress={() => undefined} />
        </View>
      ) : null}
    </View>
  );
}

function ComingSoonChip() {
  const theme = useTheme();
  return (
    <Text style={[Typography.labelSm, styles.comingSoon, { backgroundColor: theme.surfaceContainerHigh, color: theme.onSurfaceVariant }]}>
      Coming soon
    </Text>
  );
}

function SubItem({
  label,
  icon,
  active,
  disabled,
  comingSoon,
  href,
  onPress,
}: {
  label: string;
  icon: IconName;
  active: boolean;
  disabled?: boolean;
  /** Not built yet: disabled, "<label>, coming soon" and a visible "Coming soon" chip. */
  comingSoon?: boolean;
  /** Renders a real `<a href>` on web so the keyboard can activate it (fix cycle 1, defect 1). */
  href?: Href;
  onPress: () => void;
}) {
  const theme = useTheme();
  const fg = active ? theme.primary : theme.onSurfaceVariant;
  const inactive = !!disabled || !!comingSoon;
  return (
    <Pressable
      {...(href && !inactive ? webHref(href) : {})}
      accessibilityRole="link"
      accessibilityLabel={comingSoon ? `${label}, coming soon` : label}
      accessibilityState={{ selected: active, disabled: inactive }}
      {...ariaCurrentPage(active)}
      disabled={inactive}
      onPress={href ? onLinkPress(onPress) : onPress}
      style={({ pressed }) => [
        styles.subItem,
        active
          ? { backgroundColor: theme.surfaceContainerHigh }
          : pressed
            ? { backgroundColor: theme.surfaceContainer }
            : null,
        comingSoon && styles.disabled,
      ]}>
      <Icon name={icon} size={18} color={fg} />
      <View style={styles.subItemText}>
        <Text style={[Typography.labelMd, { color: fg }]}>{label}</Text>
        {comingSoon ? <ComingSoonChip /> : null}
      </View>
    </Pressable>
  );
}
