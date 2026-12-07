import { router, usePathname } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Pressable, Text, View, type HostInstance, type KeyDownEvent } from 'react-native';

import { Icon, type IconName } from '@packages/ui/Icon';
import { InitialsAvatar } from '@packages/ui/InitialsAvatar';
import { Popover } from '@packages/ui/Popover';

import { Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { menuKeyTarget } from '@/utils/menu-keys';
import { accountRoleLabel, hasRole } from '@/utils/roles';

import { ariaCurrentPage } from '../a11y';
import { ACCOUNT_MENU_WIDTH, styles } from './styles';

export const SETTINGS_PATH = '/settings';
export const ACCOUNTS_PATH = '/accounts';

export type AccountMenuProps = {
  /** `full`: avatar, name, role and chevron (top bar, >= 1024 px). `compact`: avatar only (app bar). */
  variant?: 'full' | 'compact';
  testID?: string;
};

/** `aria-haspopup` for the trigger. React Native's types do not include it; react-native-web forwards it. */
const ARIA_HAS_POPUP_MENU: object = Platform.OS === 'web' ? { 'aria-haspopup': 'menu' } : {};

/**
 * Top-right account button for the signed-in portal shell. Opens a dropdown with the profile
 * (avatar, name, email, role label), "User Accounts" (account managers only), "Settings" and "Sign out".
 */
export function AccountMenu({ variant = 'compact', testID }: AccountMenuProps) {
  const theme = useTheme();
  const { session, signOut } = useAuth();
  const pathname = usePathname();
  const trigger = useRef<HostInstance>(null);
  const items = useRef<(HostInstance | null)[]>([]);
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  // A route change closes the menu (adjusting state while rendering, not in an effect).
  const [shownPath, setShownPath] = useState(pathname);
  if (shownPath !== pathname) {
    setShownPath(pathname);
    setOpen(false);
  }

  const name = session?.officer.name.trim() ?? '';
  const email = session?.officer.email ?? '';
  const roleLabel = accountRoleLabel(session?.roles, session?.officer.desk);
  const onSettings = pathname === SETTINGS_PATH;
  const onAccounts = pathname === ACCOUNTS_PATH;
  // Same rule as the /accounts route guard (RootNavigator) and the admin landing page.
  const canManageAccounts = hasRole(session?.roles, 'admin');
  const full = variant === 'full';

  const close = () => setOpen(false);

  const openSettings = () => {
    close();
    if (!onSettings) router.navigate(SETTINGS_PATH);
  };

  const openAccounts = () => {
    close();
    if (!onAccounts) router.navigate(ACCOUNTS_PATH);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    // Close first so the Modal never outlives the shell; the route guard then sends the user to /login.
    close();
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  // Web only: ArrowUp/ArrowDown/Home/End move focus between the items (the WAI-ARIA menu pattern).
  const handleKeyDown = (event: KeyDownEvent) => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const nodes = items.current.filter((n): n is HostInstance => n !== null);
    // On react-native-web a host instance is the DOM element.
    const current = nodes.indexOf(document.activeElement as unknown as HostInstance);
    const target = menuKeyTarget(event.nativeEvent.key, current, nodes.length);
    if (target === null) return;
    event.preventDefault();
    nodes[target]?.focus();
  };

  return (
    <>
      <Pressable
        ref={trigger}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={name ? `Account menu for ${name}` : 'Account menu'}
        accessibilityHint="Profile, settings and sign out"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        {...ARIA_HAS_POPUP_MENU}
        onPress={() => setOpen(true)}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={({ pressed }) => [
          styles.trigger,
          full && styles.triggerFull,
          (pressed || hovered || open) && { backgroundColor: theme.surfaceContainerHigh },
        ]}>
        <InitialsAvatar name={name} size={full ? 32 : 36} shape="circle" />
        {full ? (
          <>
            <View style={styles.triggerText}>
              <Text style={[Typography.labelMd, { color: theme.onSurface }]} numberOfLines={1}>
                {name || 'Account'}
              </Text>
              {roleLabel ? (
                <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]} numberOfLines={1}>
                  {roleLabel}
                </Text>
              ) : null}
            </View>
            <Icon name="expand-more" size={20} color={theme.onSurfaceVariant} />
          </>
        ) : null}
      </Pressable>
      <Popover
        visible={open}
        onRequestClose={close}
        anchorRef={trigger}
        width={ACCOUNT_MENU_WIDTH}
        role="menu"
        accessibilityLabel="Account"
        onKeyDown={handleKeyDown}
        panelStyle={styles.panel}
        testID="account-menu">
        <View
          testID="account-menu-profile"
          accessible
          accessibilityLabel={[name, email, roleLabel].filter(Boolean).join(', ')}
          style={styles.profile}>
          <InitialsAvatar name={name} size={44} shape="circle" />
          <View style={styles.profileText}>
            <Text style={[Typography.titleMd, { color: theme.onSurface }]}>{name || 'Account'}</Text>
            {email ? (
              <Text
                style={[Typography.bodyMd, styles.email, { color: theme.onSurfaceVariant }]}
                numberOfLines={Platform.OS === 'web' ? undefined : 2}
                ellipsizeMode="middle">
                {email}
              </Text>
            ) : null}
            {roleLabel ? (
              <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>{roleLabel}</Text>
            ) : null}
          </View>
        </View>
        <View role="separator" style={[styles.divider, { backgroundColor: theme.outlineVariant }]} />
        <View style={styles.items}>
          {canManageAccounts ? (
            <MenuItem
              ref={(node) => {
                items.current[0] = node;
              }}
              label="User Accounts"
              icon="manage-accounts"
              current={onAccounts}
              onPress={openAccounts}
            />
          ) : null}
          <MenuItem
            ref={(node) => {
              items.current[1] = node;
            }}
            label="Settings"
            icon="settings"
            current={onSettings}
            onPress={openSettings}
          />
          <MenuItem
            ref={(node) => {
              items.current[2] = node;
            }}
            label={signingOut ? 'Signing out…' : 'Sign out'}
            icon="logout"
            disabled={signingOut}
            onPress={() => void handleSignOut()}
          />
        </View>
      </Popover>
    </>
  );
}

type MenuItemProps = {
  ref: (node: HostInstance | null) => void;
  label: string;
  icon: IconName;
  onPress: () => void;
  /** The page this item leads to is the current page. */
  current?: boolean;
  disabled?: boolean;
};

function MenuItem({ ref, label, icon, onPress, current = false, disabled = false }: MenuItemProps) {
  const theme = useTheme();
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      ref={ref}
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      accessibilityState={{ selected: current, disabled }}
      {...ariaCurrentPage(current)}
      disabled={disabled}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.item,
        (pressed || hovered || current) && !disabled && { backgroundColor: theme.surfaceContainer },
      ]}>
      <Icon name={icon} size={20} color={theme.onSurfaceVariant} />
      <Text style={[Typography.labelLg, { color: disabled ? theme.onSurfaceVariant : theme.onSurface }]}>{label}</Text>
    </Pressable>
  );
}
