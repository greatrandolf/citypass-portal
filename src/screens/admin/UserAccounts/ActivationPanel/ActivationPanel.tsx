import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { QrCode } from '@packages/ui/QrCode';

import { Colors, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { clipboardService, type Activation } from '@/services';
import { buildActivationUrl } from '@/utils/activation-link';
import { formatManilaDateTime } from '@/utils/dates';

import { styles } from './styles';

export const QR_SIZE = 240;
export const SHOWN_ONCE_TEXT = 'Single use. This link is shown only now; regenerate to get a new one.';
export const NO_ORIGIN_TEXT = 'Open User Accounts in the web portal to share activation links.';
const COPIED_MS = 2500;

export type ActivationPanelProps = {
  name: string;
  activation: Activation;
  /** The portal's web origin, or null on a native build without EXPO_PUBLIC_PORTAL_ORIGIN. */
  origin: string | null;
};

/**
 * The activation QR (Verifier: scan, then create a PIN) and the same link as text (web: set a
 * password). The token exists only in this response, so closing the panel loses it.
 */
export function ActivationPanel({ name, activation, origin }: ActivationPanelProps) {
  const theme = useTheme();
  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  if (!origin) return <Banner variant="info" message={NO_ORIGIN_TEXT} testID="activation-no-origin" />;

  const url = buildActivationUrl(origin, activation.token);
  const validUntil = formatManilaDateTime(activation.expiresAt);

  const copy = async () => {
    const ok = await clipboardService.copy(url);
    setCopied(ok ? 'ok' : 'failed');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), COPIED_MS);
  };

  return (
    <View style={styles.root} testID="activation-panel">
      <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
        In the CityPass Verifier app, {name} scans this QR code and creates a 6-digit PIN. On a computer, they open
        the link and set a password.
      </Text>
      <View style={[styles.qrFrame, { borderColor: theme.outlineVariant, backgroundColor: Colors.light.qrLight }]}>
        <QrCode payload={url} size={QR_SIZE} accessibilityLabel={`Activation QR code for ${name}`} testID="activation-qr" />
      </View>
      <View style={[styles.linkBox, { backgroundColor: theme.surfaceContainer, borderColor: theme.outlineVariant }]}>
        <Text selectable style={[Typography.monoSm, styles.link, { color: theme.onSurface }]} testID="activation-link">
          {url}
        </Text>
      </View>
      <View style={styles.actions}>
        <Button
          label={copied === 'ok' ? 'Copied' : 'Copy link'}
          icon={copied === 'ok' ? 'check' : 'content-copy'}
          variant="secondary"
          onPress={() => void copy()}
          testID="copy-activation-link"
        />
        {copied === 'failed' ? (
          <Text accessibilityRole="alert" style={[Typography.labelMd, { color: theme.error }]}>
            Could not copy. Select the link and copy it.
          </Text>
        ) : null}
      </View>
      <Text style={[Typography.labelLg, { color: theme.onSurface }]} testID="activation-valid-until">
        {`Valid until ${validUntil ?? '—'} (Asia/Manila)`}
      </Text>
      <Banner variant="info" message={SHOWN_ONCE_TEXT} testID="activation-shown-once" />
    </View>
  );
}
