import { Slot, usePathname } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBreakpoint } from '@packages/responsive';

import { useTheme } from '@/hooks/use-theme';
import { VendorWorkspaceProvider } from '@/hooks/use-vendor-workspace';

import { AppBar } from './AppBar';
import { NavSheet } from './NavSheet';
import { SidebarNav } from './SidebarNav';
import { isReportsPath } from './SidebarNav/workflow-group';
import { styles } from './styles';
import { TopBar, type TopBarActions } from './TopBar';

export const DEFAULT_OFFICE = 'Office of the City Market Administrator';

export type PageChrome = {
  /** First breadcrumb segment. */
  office: string;
  /** Last breadcrumb segment; undefined uses the TopBar default (Vendor Management System). */
  section: string | undefined;
  /** Which page actions the top bar shows. */
  actions: TopBarActions;
};

/** Breadcrumb and top-bar actions per page. */
export function chromeFor(pathname: string): PageChrome {
  if (pathname.startsWith('/street-sweepers')) {
    return { office: 'Department of Public Services', section: 'Street Sweeper Management', actions: 'sweepers' };
  }
  if (isReportsPath(pathname)) return { office: DEFAULT_OFFICE, section: 'Inspection Reports', actions: null };
  const page = (section: string | undefined): PageChrome => ({
    office: DEFAULT_OFFICE,
    section,
    actions: pathname === '/vendors' ? 'vendors' : null,
  });
  switch (pathname) {
    case '/settings':
      return page('Settings');
    case '/accounts':
      return page('User Accounts');
    case '/home':
      return page('Home');
    default:
      return page(undefined);
  }
}

/** Last breadcrumb segment per page (Vendor Management pages use the TopBar default). */
export function sectionFor(pathname: string): string | undefined {
  return chromeFor(pathname).section;
}

/**
 * Portal shell for every signed-in page: sidebar at >= 1024 px, app bar + nav sheet below. Role-aware nav.
 * The account menu (profile, Settings, Sign out) sits at the top right: in the top bar when wide, in the app bar when narrow.
 */
export function PortalNavigator() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { hasSidebar } = useBreakpoint();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const chrome = chromeFor(pathname);

  return (
    <VendorWorkspaceProvider>
      <View
        style={[
          styles.root,
          hasSidebar && styles.wide,
          { backgroundColor: theme.surface, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right },
        ]}>
        {hasSidebar ? (
          <View
            style={[
              styles.sidebar,
              { backgroundColor: theme.surfaceContainerLow, borderRightColor: theme.outlineVariant, paddingBottom: insets.bottom },
            ]}>
            <ScrollView style={styles.sidebarScroll}>
              <SidebarNav />
            </ScrollView>
          </View>
        ) : null}
        <View style={styles.main}>
          {hasSidebar ? null : <AppBar onOpenMenu={() => setMenuOpen(true)} />}
          <TopBar office={chrome.office} section={chrome.section} actions={chrome.actions} />
          <View style={styles.content}>
            <Slot />
          </View>
        </View>
      </View>
      {hasSidebar ? null : <NavSheet visible={menuOpen} onClose={() => setMenuOpen(false)} />}
    </VendorWorkspaceProvider>
  );
}
