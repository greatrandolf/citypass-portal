import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { QrCode } from '@packages/ui/QrCode';

import { Colors, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { clipboardService, shareService, type AccountRole, type Activation } from '@/services';
import { buildActivationUrl } from '@/utils/activation-link';
import { activationModeFor, hasAppRole } from '@/utils/activation-mode';
import { formatManilaDateTime } from '@/utils/dates';

import { styles } from './styles';

export const QR_SIZE = 240;
export const SHOWN_ONCE_TEXT = 'Single use. This link is shown only now; regenerate to get a new one.';
export const NO_ORIGIN_TEXT = 'Open User Accounts in the web portal to share activation links.';
export const COPY_FAILED_TEXT = 'Could not copy. Select the link and copy it.';
export const SHARE_FAILED_TEXT = 'Could not share. Copy the link instead.';
export const SHARE_TITLE = 'CityPass account activation';
/** Web mode for an account with no CityPass app role (ci-location-role D4): why there is no QR. */
export const NO_APP_QR_TEXT =
  'No app QR code: the CityPass app is for Inspector and Credit Investigation Location accounts. This link sets a web portal password.';
export const BOTH_ONE_USE_TEXT =
  'The link works once: for a phone PIN or a web password, not both. Regenerate the activation to set up the other.';

/** Web portal only (Admin, Super Admin, Officer): no QR code, the link is sent to the person. */
export const WEB_INTRO = (name: string, email: string) =>
  `Send this link to ${name}. They open it in a web browser, create a password and confirm it, then sign in with ${email}.`;
/** Verifier only (Inspector): unchanged from before the portal activation modes. */
export const VERIFIER_INTRO = (name: string) =>
  `In the CityPass Verifier app, ${name} scans this QR code and creates a 6-digit PIN. On a computer, they open the link and set a password.`;
/** A Verifier role and a portal role: the same single-use link works for either. */
export const BOTH_INTRO = (name: string, email: string) =>
  `In the CityPass Verifier app, ${name} scans this QR code and creates a 6-digit PIN. For the web portal, send them the link: they open it in a web browser, create a password and confirm it, then sign in with ${email}.`;

export const shareText = (email: string, validUntil: string | null) =>
  validUntil
    ? `Activate your CityPass account (${email}). The link works once and expires ${validUntil} (Asia/Manila).`
    : `Activate your CityPass account (${email}). The link works once.`;

const FEEDBACK_MS = 2500;

export type ActivationPanelProps = {
  name: string;
  /** The account's sign-in email (shown in the instructions and the share text). */
  email: string;
  /** The account's stored roles: they decide the activation mode (web, Verifier, or both). */
  roles: readonly AccountRole[];
  activation: Activation;
  /** The portal's web origin, or null on a native build without EXPO_PUBLIC_PORTAL_ORIGIN. */
  origin: string | null;
};

/**
 * The account's activation link. Portal accounts (`web` mode) get the link only, to send to the
 * person, who creates a password on the web. Verifier accounts also get the QR code (scan, then
 * create a PIN); accounts with both kinds of role are told the link works once, for either.
 * Portal accounts with no app role are told why there is no QR (a Super Admin holds app roles, so
 * it is not).
 * The token exists only in this response, so closing the panel loses it.
 */
export function ActivationPanel({ name, email, roles, activation, origin }: ActivationPanelProps) {
  const theme = useTheme();
  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null);
  const [shareFailed, setShareFailed] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  if (!origin) return <Banner variant="info" message={NO_ORIGIN_TEXT} testID="activation-no-origin" />;

  const mode = activationModeFor(roles);
  const url = buildActivationUrl(origin, activation.token);
  const validUntil = formatManilaDateTime(activation.expiresAt);
  const canShare = shareService.canShare(url);
  const noAppQr = mode === 'web' && !hasAppRole(roles);
  const intro = mode === 'web' ? WEB_INTRO(name, email) : mode === 'both' ? BOTH_INTRO(name, email) : VERIFIER_INTRO(name);

  const copy = async () => {
    const ok = await clipboardService.copy(url);
    setCopied(ok ? 'ok' : 'failed');
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(null), FEEDBACK_MS);
  };

  const share = async () => {
    setShareFailed(false);
    const outcome = await shareService.share({ title: SHARE_TITLE, text: shareText(email, validUntil), url });
    // A cancelled share sheet is the user's choice: say nothing.
    setShareFailed(outcome === 'failed');
  };

  return (
    <View style={styles.root} testID="activation-panel">
      <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]} testID="activation-intro">
        {intro}
      </Text>
      {mode === 'web' ? null : (
        <View style={[styles.qrFrame, { borderColor: theme.outlineVariant, backgroundColor: Colors.light.qrLight }]}>
          <QrCode payload={url} size={QR_SIZE} accessibilityLabel={`Activation QR code for ${name}`} testID="activation-qr" />
        </View>
      )}
      <View style={[styles.linkBox, { backgroundColor: theme.surfaceContainer, borderColor: theme.outlineVariant }]}>
        <Text selectable style={[Typography.monoSm, styles.link, { color: theme.onSurface }]} testID="activation-link">
          {url}
        </Text>
      </View>
      <View style={styles.actions}>
        <Button
          label={copied === 'ok' ? 'Copied' : 'Copy link'}
          icon={copied === 'ok' ? 'check' : 'content-copy'}
          // The link is the only thing to hand over in web mode, so copying it is the main action.
          variant={mode === 'web' ? 'primary' : 'secondary'}
          onPress={() => void copy()}
          testID="copy-activation-link"
        />
        {canShare ? (
          <Button label="Share link" icon="upload" variant="outline" onPress={() => void share()} testID="share-activation-link" />
        ) : null}
      </View>
      {copied === 'failed' ? (
        <Text accessibilityRole="alert" style={[Typography.labelMd, { color: theme.error }]} testID="activation-copy-failed">
          {COPY_FAILED_TEXT}
        </Text>
      ) : null}
      {shareFailed ? (
        <Text accessibilityRole="alert" style={[Typography.labelMd, { color: theme.error }]} testID="activation-share-failed">
          {SHARE_FAILED_TEXT}
        </Text>
      ) : null}
      <Text style={[Typography.labelLg, { color: theme.onSurface }]} testID="activation-valid-until">
        {`Valid until ${validUntil ?? '—'} (Asia/Manila)`}
      </Text>
      {noAppQr ? <Banner variant="info" message={NO_APP_QR_TEXT} testID="activation-no-app-qr" /> : null}
      {mode === 'both' ? <Banner variant="info" message={BOTH_ONE_USE_TEXT} testID="activation-one-use" /> : null}
      <Banner variant="info" message={SHOWN_ONCE_TEXT} testID="activation-shown-once" />
    </View>
  );
}
