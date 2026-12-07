import { Image } from 'expo-image';
import { memo, useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Checkbox } from '@packages/ui/Checkbox';
import { Icon } from '@packages/ui/Icon';

import { Typography, type ColorPalette } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Vendor } from '@/services';
import { formatDisplayDate } from '@/utils/dates';
import { EXPIRY_INLINE_LABEL, type ExpiryStatus } from '@/utils/expiry';

import { styles } from './styles';

export type BatchQueueRowProps = {
  vendor: Vendor;
  status: ExpiryStatus | null;
  selected: boolean;
  previewed: boolean;
  compact: boolean;
  divider: boolean;
  onToggle: (id: string, selected: boolean) => void;
  onPreview: (id: string) => void;
  /** The inline editor is open under this row. */
  expanded: boolean;
  onToggleEdit: (id: string) => void;
  /** A save for this vendor is in flight: the Edit toggle cannot be pressed. */
  editDisabled?: boolean;
  /** Rendered under the row while `expanded`. */
  editor?: ReactNode;
  /**
   * Web only (Amendment C): while `expanded`, the summary row is `position: sticky` at this `top`
   * (the sticky queue header's height), inside its own summary + editor block. Undefined = never sticky.
   */
  stickyTop?: number;
};

/**
 * Web only: when the row's editor opens (expanded goes false to true, not on mount), waits two
 * frames so the previous row's editor has collapsed, then scrolls the row's summary + editor block
 * to sit right under the sticky queue header (`stickyTop`). Smooth unless the user prefers reduced
 * motion. Focus is left where it is (on the Edit toggle).
 */
function useScrollIntoViewOnExpand(expanded: boolean, stickyTop: number | undefined) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const wasExpanded = useRef(expanded);
  const top = useRef(stickyTop);
  // Latest header height, read when the scroll runs (without re-running the scroll effect).
  useEffect(() => {
    top.current = stickyTop;
  }, [stickyTop]);

  useEffect(() => {
    const opened = expanded && !wasExpanded.current;
    wasExpanded.current = expanded;
    if (!opened || top.current === undefined || typeof requestAnimationFrame === 'undefined') return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        // react-native-web renders a View as a DOM element; the RN ref type does not say so.
        const node = ref.current as unknown as HTMLElement | null;
        if (!node || typeof node.scrollIntoView !== 'function') return;
        node.style.scrollMarginTop = `${top.current ?? 0}px`;
        const reduce = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        node.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [expanded]);

  return ref;
}

function expiryColor(status: ExpiryStatus | null, t: ColorPalette): string {
  if (status === 'expired') return t.error;
  if (status === 'expiring-soon') return t.warning;
  return t.onSurfaceVariant;
}

/** Association code and type of business, shown under the name: "ABC · DRY GOODS". */
export function vendorSubtitle(vendor: Pick<Vendor, 'associationCode' | 'businessType'>): string {
  return [vendor.associationCode, vendor.businessType].filter((part) => part.trim()).join(' · ');
}

function BatchQueueRowBase({
  vendor,
  status,
  selected,
  previewed,
  compact,
  divider,
  onToggle,
  onPreview,
  expanded,
  onToggleEdit,
  editDisabled = false,
  editor,
  stickyTop,
}: BatchQueueRowProps) {
  const t = useTheme();
  const hasPhoto = !!vendor.photoUri;
  const expiryText = formatDisplayDate(vendor.expiryDate) ?? vendor.expiryDate;
  const inlineLabel = status && status !== 'active' ? EXPIRY_INLINE_LABEL[status] : null;
  const color = expiryColor(status, t);
  const blockRef = useScrollIntoViewOnExpand(expanded, stickyTop);

  const photo = hasPhoto ? (
    <Image
      source={{ uri: vendor.photoUri ?? undefined }}
      contentFit="cover"
      accessibilityLabel={`Photo of ${vendor.fullName}`}
      style={[styles.thumb, { borderColor: t.outlineVariant }]}
    />
  ) : (
    <View style={[styles.thumb, styles.thumbEmpty, { borderColor: t.outlineVariant, backgroundColor: t.surfaceContainer }]}>
      <Icon name="person" size={20} color={t.onSurfaceVariant} />
    </View>
  );

  const nameBlock = (
    <View style={styles.vendorText}>
      <Text style={[Typography.bodyMd, { color: t.onSurface }]} numberOfLines={compact ? 2 : 1}>
        {vendor.fullName}
      </Text>
      <Text style={[Typography.labelSm, { color: t.onSurfaceVariant }]} numberOfLines={1}>
        {vendorSubtitle(vendor)}
      </Text>
      {hasPhoto ? null : <Text style={[Typography.labelSm, { color: t.error }]}>No photo</Text>}
    </View>
  );

  const idBlock = (
    <>
      <Icon name="qr" size={18} color={t.primary} />
      <Text style={[Typography.monoMd, { color: t.primary, fontVariant: ['tabular-nums'] }]} numberOfLines={1}>
        {vendor.id}
      </Text>
    </>
  );

  const expiryBlock = (
    <View>
      <Text style={[Typography.bodyMd, { color, fontVariant: ['tabular-nums'] }]}>{expiryText}</Text>
      {inlineLabel ? <Text style={[Typography.labelSm, { color }]}>{inlineLabel}</Text> : null}
    </View>
  );

  // Previewing is a row press (or Edit, which also previews); photos are added in the row editor.
  const actions = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Edit ${vendor.fullName}`}
      accessibilityState={{ expanded }}
      aria-expanded={expanded}
      disabled={editDisabled}
      hitSlop={6}
      testID={`edit-toggle-${vendor.id}`}
      onPress={() => onToggleEdit(vendor.id)}
      style={({ pressed }) => [
        styles.editToggle,
        {
          borderColor: expanded ? t.primary : t.outlineVariant,
          backgroundColor: expanded || pressed ? t.surfaceContainerHigh : t.surfaceContainerLowest,
        },
      ]}>
      <Icon name="expand-more" size={20} color={t.primary} style={expanded && styles.chevronOpen} />
    </Pressable>
  );

  // A stuck row covers the editor as it scrolls under it, so it needs an opaque background.
  const pinned = expanded && stickyTop !== undefined;
  const restBg = pinned ? t.surfaceContainerLowest : 'transparent';
  const rowStyle = ({ pressed }: { pressed: boolean }) => [
    compact ? styles.card : styles.row,
    { backgroundColor: previewed || pressed ? t.surfaceContainerLow : restBg },
    previewed && { boxShadow: `inset 3px 0 0 ${t.primary}` },
    pinned && [styles.rowStickyWeb, styles.rowPinned, { top: stickyTop, borderBottomColor: t.outlineVariant }],
  ];

  return (
    <View ref={blockRef} testID={`editor-block-${vendor.id}`} style={divider && [styles.rowDivider, { borderTopColor: t.outlineVariant }]}>
    {/* The row is pressable for pointer users; the Edit toggle (which also previews) is the accessible equivalent. */}
    <Pressable
      testID={`queue-row-${vendor.id}`}
      accessible={false}
      accessibilityState={{ selected: previewed }}
      aria-selected={previewed}
      onPress={() => onPreview(vendor.id)}
      style={rowStyle}>
      {compact ? (
        <>
          <View style={styles.cardTop}>
            <Checkbox checked={selected} label={`Select ${vendor.fullName}`} onChange={(next) => onToggle(vendor.id, next)} />
            {photo}
            {nameBlock}
            <View style={styles.cardActions}>{actions}</View>
          </View>
          <View style={styles.cardMeta}>
            <View style={styles.metaItem}>
              <Text style={[Typography.labelSm, { color: t.onSurfaceVariant }]}>ID & QR</Text>
              <View style={styles.titleRow}>{idBlock}</View>
            </View>
            <View style={styles.metaItem}>
              <Text style={[Typography.labelSm, { color: t.onSurfaceVariant }]}>Expiry</Text>
              {expiryBlock}
            </View>
          </View>
        </>
      ) : (
        <>
          <View style={styles.colCheck}>
            <Checkbox checked={selected} label={`Select ${vendor.fullName}`} onChange={(next) => onToggle(vendor.id, next)} />
          </View>
          <View style={styles.colVendor}>
            {photo}
            {nameBlock}
          </View>
          <View style={styles.colId}>{idBlock}</View>
          <View style={styles.colExpiry}>{expiryBlock}</View>
          <View style={styles.colAction}>{actions}</View>
        </>
      )}
    </Pressable>
    {expanded ? editor : null}
    </View>
  );
}

export const BatchQueueRow = memo(BatchQueueRowBase);
