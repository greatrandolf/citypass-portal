import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner } from '@packages/ui/Banner';
import { Card } from '@packages/ui/Card';
import { SegmentedControl } from '@packages/ui/SegmentedControl';
import { useBreakpoint } from '@packages/responsive';

import { DocumentTitle } from '@/components/DocumentTitle';
import { Colors, Typography } from '@/constants/theme';
import { THEME_MODE_OPTIONS, themeModeLabel } from '@/constants/theme-modes';
import { useTheme } from '@/hooks/use-theme';
import { useThemePreference } from '@/hooks/use-theme-preference';
import type { ResolvedTheme } from '@/types/theme-preference';

import { styles } from './styles';

export function SettingsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isFormTwoCol } = useBreakpoint();
  const { preference, setPreference, resolved, loaded, saveError } = useThemePreference();

  const status =
    preference === 'system'
      ? `Following your device: currently ${themeModeLabel(resolved)}.`
      : `Always ${themeModeLabel(preference)}, whatever your device uses.`;

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[isFormTwoCol ? styles.content : styles.contentCompact, { paddingBottom: insets.bottom + 24 }]}>
      <DocumentTitle title="Settings" />
      <View style={styles.page}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[isFormTwoCol ? Typography.displayMd : Typography.displayMdMobile, { color: theme.onSurface }]}>
            Settings
          </Text>
          <Text style={[Typography.bodyLg, { color: theme.onSurfaceVariant }]}>
            Preferences for this device. They stay after you sign out.
          </Text>
        </View>

        <Card testID="appearance-card">
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={[Typography.titleLgDisplay, { color: theme.onSurface }]}>
              Appearance
            </Text>
            <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
              Choose how the CityPass portal is displayed. Printed ID cards always use the light design.
            </Text>
          </View>

          {saveError ? (
            <Banner
              variant="error"
              testID="theme-save-error"
              message="Your display mode could not be saved on this device. It applies until you reload."
            />
          ) : null}

          {loaded ? (
            <View style={[styles.body, isFormTwoCol && styles.bodyWide]}>
              <SegmentedControl
                label="Display mode"
                layout="list"
                options={THEME_MODE_OPTIONS}
                value={preference}
                onChange={setPreference}
                testID="theme-mode"
                style={styles.options}
              />
              <View style={styles.previewColumn}>
                <ThemePreview name={resolved} />
                <Text testID="theme-status" style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
                  {status}
                </Text>
              </View>
            </View>
          ) : (
            <View
              style={styles.loading}
              accessible
              accessibilityRole="progressbar"
              accessibilityState={{ busy: true }}
              accessibilityLabel="Loading display preference">
              <ActivityIndicator color={theme.primary} />
            </View>
          )}
        </Card>
      </View>
    </ScrollView>
  );
}

/** Miniature of the portal in the active palette: sidebar, top bar, a card and a button. */
function ThemePreview({ name }: { name: ResolvedTheme }) {
  const p = Colors[name];
  return (
    <View
      testID="theme-preview"
      accessibilityRole="image"
      accessibilityLabel={`Preview of the ${themeModeLabel(name).toLowerCase()} palette`}
      style={[styles.preview, { backgroundColor: p.surface, borderColor: p.outlineVariant }]}>
      <View style={[styles.previewSidebar, { backgroundColor: p.surfaceContainerLow, borderRightColor: p.outlineVariant }]}>
        <View style={[styles.previewNavActive, { backgroundColor: p.primary }]} />
        <View style={[styles.previewLine, { backgroundColor: p.outlineVariant }]} />
        <View style={[styles.previewLine, { backgroundColor: p.outlineVariant }]} />
      </View>
      <View style={styles.previewMain}>
        <View style={[styles.previewTopBar, { backgroundColor: p.surfaceContainerLowest, borderBottomColor: p.outlineVariant }]} />
        <View style={[styles.previewCard, { backgroundColor: p.surfaceContainerLowest, borderColor: p.outlineVariant }]}>
          <View style={[styles.previewTitle, { backgroundColor: p.onSurface }]} />
          <View style={[styles.previewLine, { backgroundColor: p.onSurfaceVariant }]} />
          <View style={[styles.previewButton, { backgroundColor: p.primary }]} />
        </View>
      </View>
    </View>
  );
}
