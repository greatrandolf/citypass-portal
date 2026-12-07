import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@packages/ui/Badge';
import { Banner } from '@packages/ui/Banner';
import { BrandMark } from '@packages/ui/BrandMark';
import { Button } from '@packages/ui/Button';
import { TextField } from '@packages/ui/TextField';

import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useCheckActivation, useRedeemActivationWeb } from '@/hooks/use-accounts';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { ACCOUNTS_ERROR_MESSAGES, ACTIVATION_INVALID_MESSAGE, AccountsError, type ActivationPreview } from '@/services';
import { PASSWORD_HINT, PASSWORD_MESSAGES, validatePassword } from '@/utils/password-policy';
import { displayRoles, landingPath, ROLE_LABELS } from '@/utils/roles';

import { ACTIVATION_LINKS_SUPPORTED, activationTokenSnapshot, subscribeActivationToken } from './read-activation-hash';
import { styles } from './styles';

export const OPEN_IN_BROWSER_TEXT = 'Open this activation link in a web browser to set your password.';
export const PASSWORD_SAVED_TEXT = 'Your password is set. Sign in with your email and new password.';

type FieldErrors = { password?: string; confirm?: string };

/**
 * `/activate#token=…`: the user sets a web password for an account an admin created. The token is
 * read from the fragment once (and removed from the URL), checked with `checkActivation`, and
 * redeemed with `redeemActivationWeb`; then the user is signed in and routed by role.
 */
export function ActivateScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { status, session, signIn, signOut } = useAuth();
  // The fragment is read on the client only; the server snapshot (static render) is undefined.
  const fragmentToken = useSyncExternalStore(subscribeActivationToken, activationTokenSnapshot, () => undefined);
  useClearRouterHash(fragmentToken !== undefined);
  // Set when the server says the token no longer works (e.g. used in another tab meanwhile).
  const [invalidated, setInvalidated] = useState(false);
  const token = invalidated ? null : fragmentToken;
  const [completing, setCompleting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Checked only while signed out (a signed-in visitor must sign out first).
  const check = useCheckActivation(token ?? null, status === 'signed-out');

  let body: ReactNode;
  if (!ACTIVATION_LINKS_SUPPORTED) {
    body = <Banner variant="info" message={OPEN_IN_BROWSER_TEXT} testID="activate-native" />;
  } else if (status === 'signed-in' && session && !completing) {
    body = (
      <View style={styles.section} testID="activate-signed-in">
        <Banner
          variant="info"
          title={`Signed in as ${session.officer.name}`}
          message="Sign out to activate another account with this link."
        />
        <Button
          label="Sign out"
          loadingLabel="Signing out"
          icon="logout"
          variant="secondary"
          loading={signingOut}
          fullWidth
          onPress={() => {
            setSigningOut(true);
            void signOut().finally(() => setSigningOut(false));
          }}
        />
      </View>
    );
  } else if (token === undefined || (token && (check.status === 'loading' || check.status === 'idle'))) {
    body = (
      <View style={styles.loading} accessible accessibilityRole="progressbar" accessibilityLabel="Checking activation link">
        <ActivityIndicator color={theme.primary} />
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>Checking your activation link…</Text>
      </View>
    );
  } else if (!token || (check.status === 'error' && check.error instanceof AccountsError && check.error.code === 'activation-invalid')) {
    body = <Banner variant="error" message={ACTIVATION_INVALID_MESSAGE} testID="activate-invalid" />;
  } else if (check.status !== 'ok') {
    body = (
      <View style={styles.section}>
        <Banner variant="error" message={ACCOUNTS_ERROR_MESSAGES.network} testID="activate-error" />
        <Button label="Try again" icon="refresh" variant="secondary" onPress={check.retry} />
      </View>
    );
  } else {
    body = (
      <PasswordForm
        token={token}
        preview={check.data}
        onInvalid={() => setInvalidated(true)}
        onRedeemed={async (email, password) => {
          setCompleting(true);
          try {
            const next = await signIn(email, password);
            router.replace(landingPath(next.roles));
          } catch {
            setCompleting(false);
            return false;
          }
          return true;
        }}
      />
    );
  }

  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: theme.surface }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <DocumentTitle title="Activate account" />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled">
        <View style={[styles.card, { backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant }]}>
          <View style={[styles.header, { backgroundColor: theme.primary }]}>
            <BrandMark size={48} accessibilityLabel="CityPass Cebu seal" />
            <Text accessibilityRole="header" style={[Typography.headlineMd, styles.center, { color: theme.onPrimary }]}>
              Activate your account
            </Text>
            <Text style={[Typography.labelLg, styles.subtitle, { color: theme.onPrimary }]}>CityPass Cebu · City Hall Portal</Text>
          </View>
          <View style={[styles.rule, { backgroundColor: theme.secondaryContainer }]} />
          <View style={styles.body}>{body}</View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/**
 * BUG-1: Expo Router keeps the URL fragment as the route's `#` param and appends it on every
 * state → URL sync, so `history.replaceState` alone is undone by the router's next URL write.
 * Once the fragment was read into memory (`captured`), the `#` param is removed from the router
 * state too, so neither the router nor the address bar keeps the token.
 *
 * - `navigation.replaceParams` (REPLACE_PARAMS) is used because `setParams` merges: `{ '#': undefined }`
 *   would leave a `#` key behind.
 * - The screen's own `navigation` is used, not `router.setParams`: the imperative router dispatches
 *   through the root container, and on first mount this screen's effect runs before its navigator has
 *   registered there, so the action was dropped (seen in the router test).
 * - Only the param's presence is read here; the token itself always comes from `read-activation-hash`.
 */
function useClearRouterHash(captured: boolean) {
  const { '#': routerHash, ...otherParams } = useLocalSearchParams<{ '#'?: string }>();
  const hashInRouter = Boolean(routerHash);
  const navigation = useNavigation();
  // Serialized so the effect depends on the values, not on a new object every render.
  const otherParamsJson = JSON.stringify(otherParams);
  useEffect(() => {
    if (!ACTIVATION_LINKS_SUPPORTED || !captured || !hashInRouter) return;
    // The activate route's param list is untyped, so `replaceParams` cannot check this object.
    navigation.replaceParams(JSON.parse(otherParamsJson) as never);
  }, [captured, hashInRouter, navigation, otherParamsJson]);
}

type PasswordFormProps = {
  token: string;
  preview: ActivationPreview;
  onInvalid: () => void;
  /** Signs in; resolves false when the sign-in failed (the password is still set). */
  onRedeemed: (email: string, password: string) => Promise<boolean>;
};

function PasswordForm({ token, preview, onInvalid, onRedeemed }: PasswordFormProps) {
  const theme = useTheme();
  const redeem = useRedeemActivationWeb();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [savedButSignedOut, setSavedButSignedOut] = useState(false);
  const inFlight = useRef(false);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);

  if (savedButSignedOut) {
    return (
      <View style={styles.section}>
        <Banner variant="success" message={PASSWORD_SAVED_TEXT} testID="activate-saved" />
        <Button label="Go to sign in" role="link" icon="lock" fullWidth onPress={() => router.replace('/login')} />
      </View>
    );
  }

  const submit = async () => {
    if (inFlight.current) return;
    const rule = validatePassword(password, preview.email);
    const found: FieldErrors = {
      password: rule ?? undefined,
      confirm: !rule && password !== confirm ? PASSWORD_MESSAGES.mismatch : undefined,
    };
    setErrors(found);
    if (found.password || found.confirm) return;
    inFlight.current = true;
    setFormError(null);
    try {
      const { email } = await redeem.mutateAsync({ token, password });
      const signedIn = await onRedeemed(email, password);
      if (!signedIn) setSavedButSignedOut(true);
    } catch (error) {
      if (error instanceof AccountsError && error.code === 'activation-invalid') {
        onInvalid();
        return;
      }
      if (error instanceof AccountsError && error.fieldErrors?.password) {
        setErrors({ password: error.fieldErrors.password });
      } else {
        setFormError(error instanceof AccountsError ? error.message : ACCOUNTS_ERROR_MESSAGES.unknown);
      }
    } finally {
      inFlight.current = false;
    }
  };

  const busy = redeem.isPending;
  return (
    <View style={styles.section}>
      <View style={styles.account} testID="activate-account">
        <Text style={[Typography.titleLg, { color: theme.onSurface }]}>{preview.name}</Text>
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]} selectable>
          {preview.email}
        </Text>
        <View style={styles.roles}>
          {displayRoles(preview.roles).map((r) => (
            <Badge key={r} label={ROLE_LABELS[r]} accessibilityLabel={`Role: ${ROLE_LABELS[r]}`} />
          ))}
        </View>
      </View>
      <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
        Choose a password for the CityPass portal. You will sign in with your email and this password.
      </Text>
      {formError ? <Banner variant="error" message={formError} testID="activate-form-error" /> : null}
      <TextField
        label="Password"
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          if (errors.password) setErrors((e) => ({ ...e, password: undefined }));
        }}
        error={errors.password}
        helperText={PASSWORD_HINT}
        secureTextEntry={!show}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => confirmRef.current?.focus()}
        editable={!busy}
        testID="activate-password"
        trailingAction={{
          icon: show ? 'visibility-off' : 'visibility',
          label: show ? 'Hide password' : 'Show password',
          onPress: () => setShow((s) => !s),
        }}
      />
      <TextField
        label="Confirm password"
        inputRef={confirmRef}
        value={confirm}
        onChangeText={(v) => {
          setConfirm(v);
          if (errors.confirm) setErrors((e) => ({ ...e, confirm: undefined }));
        }}
        error={errors.confirm}
        secureTextEntry={!show}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
        editable={!busy}
        testID="activate-confirm"
      />
      <Button
        label="Set password and sign in"
        loadingLabel="Setting password"
        icon="lock"
        loading={busy}
        fullWidth
        onPress={() => void submit()}
        testID="activate-submit"
      />
    </View>
  );
}
