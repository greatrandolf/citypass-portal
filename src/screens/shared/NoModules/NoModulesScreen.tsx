import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@packages/ui/Badge';
import { Card } from '@packages/ui/Card';
import { Icon } from '@packages/ui/Icon';
import { useBreakpoint } from '@packages/responsive';

import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { displayRoles, ROLE_LABELS } from '@/utils/roles';

import { styles } from './styles';

export const NO_MODULES_TITLE = 'No modules available yet';

/**
 * Placeholder home for roles without portal screens (inspector-only, and Street Sweepers / CCTO
 * while those modules are switched off in `@/constants/modules`). Badges go through `displayRoles`,
 * so hidden roles show none.
 */
export function NoModulesScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isFormTwoCol } = useBreakpoint();
  const { session } = useAuth();
  const roles = session?.roles ?? [];

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[isFormTwoCol ? styles.content : styles.contentCompact, { paddingBottom: insets.bottom + 24 }]}>
      <DocumentTitle title="Home" />
      <View style={styles.page}>
        <Card testID="no-modules-card" style={styles.card}>
          <View style={[styles.iconWrap, { backgroundColor: theme.surfaceContainerHigh }]}>
            <Icon name="apps" size={32} color={theme.primary} />
          </View>
          <Text accessibilityRole="header" style={[isFormTwoCol ? Typography.headlineLg : Typography.headlineMd, styles.center, { color: theme.onSurface }]}>
            {NO_MODULES_TITLE}
          </Text>
          <View style={styles.identity}>
            <Text style={[Typography.titleMd, styles.center, { color: theme.onSurface }]}>{session?.officer.name ?? ''}</Text>
            <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]} selectable>
              {session?.officer.email ?? ''}
            </Text>
          </View>
          <View style={styles.roles} accessibilityLabel="Your roles">
            {displayRoles(roles).map((role) => (
              <Badge key={role} label={ROLE_LABELS[role]} variant="neutral" accessibilityLabel={`Role: ${ROLE_LABELS[role]}`} />
            ))}
          </View>
          <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>
            Your account is set up, but the CityPass portal has no screens for your role yet. Contact your
            administrator if you think you should have access to a module.
          </Text>
        </Card>
      </View>
    </ScrollView>
  );
}
