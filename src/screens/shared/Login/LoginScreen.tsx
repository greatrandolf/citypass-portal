import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@packages/ui/BrandMark';

import { DocumentTitle } from '@/components/DocumentTitle';
import { ThemeModeMenu } from '@/components/ThemeModeMenu';
import { MinTouchTarget, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { LoginForm } from './LoginForm';
import { styles } from './styles';

export function LoginScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.surface }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <DocumentTitle title="Sign in" />
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          // Top room for the display control so it never overlaps the card on short screens.
          { paddingTop: insets.top + Spacing.sm + MinTouchTarget + Spacing.sm, paddingBottom: insets.bottom + 16 },
        ]}
        keyboardShouldPersistTaps="handled">
        <View style={[styles.card, { backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant }]}>
          <View style={[styles.header, { backgroundColor: theme.primary }]}>
            <BrandMark size={56} accessibilityLabel="CityPass Cebu seal" />
            <View style={styles.headerText}>
              <Text accessibilityRole="header" style={[Typography.headlineLg, { color: theme.onPrimary }]}>
                CityPass Cebu
              </Text>
              <Text style={[Typography.labelLg, styles.subtitle, { color: theme.onPrimary }]}>Cebu City Hall Portal</Text>
            </View>
          </View>
          <View style={[styles.rule, { backgroundColor: theme.secondaryContainer }]} testID="login-gold-rule" />
          <View style={styles.body}>
            <LoginForm />
          </View>
        </View>
        <Text style={[Typography.labelSm, styles.footer, { color: theme.onSurfaceVariant }]}>
          Authorized City Hall personnel only.
        </Text>
      </ScrollView>
      {/* Reachable before sign-in; the same device preference as Settings. */}
      <View style={[styles.displayControl, { top: insets.top + Spacing.sm, right: insets.right + Spacing.sm }]}>
        <ThemeModeMenu testID="login-theme-toggle" />
      </View>
    </KeyboardAvoidingView>
  );
}
