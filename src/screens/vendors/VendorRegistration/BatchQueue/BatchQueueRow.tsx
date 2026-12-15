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
import { isPendingCi } from '@/utils/vendor-display-status';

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
   * Asks to deactivate the vendor (the screen confirms first). The Deactivate button shows only
   * while the row is checked and the vendor is active, in place of the Edit toggle (AC11).
   */
  onDeactivate?: (id: string) => void;
  /**
   * Asks to restore a deactivated vendor (the screen confirms first). Amendment E: a deactivated
   * row has no Edit toggle; while it is checked, the Restore button takes the toggle's place.
   */
  onRestore?: (id: string) => void;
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

/** Shown in a deactivated vendor's name block, so the state is not told by colour alone (AC3). */
export const DEACTIVATED_LABEL = 'Deactivated';

/**
 * ci-pending-status D9: shown in the name block of every vendor whose location is not verified on
 * site yet (including expiring and expired ones, so it agrees with the Pending CI filter).
 */
export const PENDING_CI_LABEL = 'Pending CI';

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
  onDeactivate,
  onRestore,
}: BatchQueueRowProps) {
  const t = useTheme();
  const deactivated = vendor.status === 'revoked';
  // Deactivated rows (AC3): onDeactivatedRow text and icons on the deactivated red.
  const fg = deactivated ? t.onDeactivatedRow : t.onSurface;
  const fgMuted = deactivated ? t.onDeactivatedRow : t.onSurfaceVariant;
  const hasPhoto = !!vendor.photoUri;
  const expiryText = formatDisplayDate(vendor.expiryDate) ?? vendor.expiryDate;
  const inlineLabel = status && status !== 'active' ? EXPIRY_INLINE_LABEL[status] : null;
  const color = deactivated ? t.onDeactivatedRow : expiryColor(status, t);
  const blockRef = useScrollIntoViewOnExpand(expanded, stickyTop);

  const photo = hasPhoto ? (
    <Image
      source={{ uri: vendor.photoUri ?? undefined }}
      contentFit="cover"
      accessibilityLabel={`Photo of ${vendor.fullName}`}
      style={[styles.thumb, { borderColor: deactivated ? t.onDeactivatedRow : t.outlineVariant }]}
    />
  ) : (
    <View
      style={[
        styles.thumb,
        styles.thumbEmpty,
        deactivated
          ? { borderColor: t.onDeactivatedRow, backgroundColor: t.deactivatedRowPressed }
          : { borderColor: t.outlineVariant, backgroundColor: t.surfaceContainer },
      ]}>
      <Icon name="person" size={20} color={fgMuted} />
    </View>
  );

  const nameBlock = (
    <View style={styles.vendorText}>
      {/* The full name wraps; it is never truncated (AC1). */}
      <Text style={[Typography.bodyMd, { color: fg }]} testID={`queue-name-${vendor.id}`}>
        {vendor.fullName}
      </Text>
      <Text style={[Typography.labelSm, { color: fgMuted }]} numberOfLines={1}>
        {vendorSubtitle(vendor)}
      </Text>
      {deactivated ? (
        <View style={styles.deactivatedLabel} testID={`deactivated-label-${vendor.id}`}>
          <Icon name="block" size={14} color={t.onDeactivatedRow} />
          <Text style={[Typography.labelMd, { color: t.onDeactivatedRow }]}>{DEACTIVATED_LABEL}</Text>
        </View>
      ) : null}
      {isPendingCi(vendor) ? (
        <View style={styles.deactivatedLabel}>
          <Text style={[Typography.labelMd, { color: t.warning }]} testID={`pending-ci-label-${vendor.id}`}>
            {PENDING_CI_LABEL}
          </Text>
        </View>
      ) : null}
      {hasPhoto ? null : <Text style={[Typography.labelSm, { color: deactivated ? t.onDeactivatedRow : t.error }]}>No photo</Text>}
    </View>
  );

  const expiryBlock = (
    <View>
      <Text style={[Typography.bodyMd, { color, fontVariant: ['tabular-nums'] }]} numberOfLines={1}>{expiryText}</Text>
      {inlineLabel ? <Text style={[Typography.labelSm, { color }]}>{inlineLabel}</Text> : null}
    </View>
  );

  // Previewing is a row press (or Edit, which also previews); photos are added in the row editor.
  const showDeactivate = selected && !deactivated && !!onDeactivate;
  const showRestore = selected && deactivated && !!onRestore;
  // Amendment E: a deactivated vendor is restored before it can be edited, so it has no Edit toggle.
  const editToggle = deactivated ? null : (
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
  // Danger style: the theme's error colours; icon only (Amendment D), named by its accessibility label.
  const deactivateButton = showDeactivate ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Deactivate ${vendor.fullName}`}
      hitSlop={6}
      testID={`deactivate-${vendor.id}`}
      onPress={() => onDeactivate?.(vendor.id)}
      style={({ pressed }) => [styles.dangerButton, { backgroundColor: t.error, opacity: pressed ? 0.85 : 1 }]}>
      <Icon name="person-off" size={18} color={t.onError} />
    </Pressable>
  ) : null;
  // Restore (Amendment E): the tonal Button's orange (secondaryContainer, icon onSecondaryContainer,
  // the old editor "Restore vendor" colours), icon only, the size of the Edit toggle.
  const restoreButton = showRestore ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Restore ${vendor.fullName}`}
      hitSlop={6}
      testID={`restore-${vendor.id}`}
      // Preview first, so a keyboard user sees the card being restored (WCAG 2.1.1).
      onPress={() => {
        onPreview(vendor.id);
        onRestore?.(vendor.id);
      }}
      style={({ pressed }) => [styles.restoreButton, { backgroundColor: t.secondaryContainer, opacity: pressed ? 0.85 : 1 }]}>
      <Icon name="person-check" size={18} color={t.onSecondaryContainer} />
    </Pressable>
  ) : null;
  // AC11: a checked active row shows Deactivate in place of the Edit toggle. AC15: a checked
  // deactivated row shows Restore; an unchecked deactivated row shows no action.
  const actions = deactivated ? restoreButton : (deactivateButton ?? editToggle);

  // A stuck row covers the editor as it scrolls under it, so it needs an opaque background.
  const pinned = expanded && stickyTop !== undefined;
  const restBg = deactivated ? t.deactivatedRow : pinned ? t.surfaceContainerLowest : 'transparent';
  const activeBg = deactivated ? t.deactivatedRowPressed : t.surfaceContainerLow;
  // A deactivated row has no Edit toggle, so checking it previews it for keyboard users (WCAG 2.1.1).
  const onCheck = (next: boolean) => {
    onToggle(vendor.id, next);
    if (next && deactivated) onPreview(vendor.id);
  };
  const rowStyle = ({ pressed }: { pressed: boolean }) => [
    compact ? styles.card : styles.row,
    // Deactivated rows keep their red when previewed (the bar marks it); only a press deepens it.
    { backgroundColor: pressed || (previewed && !deactivated) ? activeBg : restBg },
    // A dark red bar on deactivated rows, so the previewed state stays visible there.
    previewed && { boxShadow: `inset ${deactivated ? 4 : 3}px 0 0 ${deactivated ? t.onDeactivatedRow : t.primary}` },
    pinned && [styles.rowStickyWeb, styles.rowPinned, { top: stickyTop, borderBottomColor: t.outlineVariant }],
  ];

  return (
    <View ref={blockRef} testID={`editor-block-${vendor.id}`} style={divider && [styles.rowDivider, { borderTopColor: t.outlineVariant }]}>
    {/* The row is pressable for pointer users. The keyboard equivalent is the Edit toggle (which also previews) on an
        active row; on a deactivated row (no Edit toggle), checking its checkbox or pressing Restore previews it. */}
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
            <Checkbox checked={selected} label={`Select ${vendor.fullName}`} onChange={onCheck} />
            {photo}
            {nameBlock}
            <View style={styles.cardActions}>{actions}</View>
          </View>
          <View style={styles.cardMeta}>
            <View style={styles.metaItem}>
              <Text style={[Typography.labelSm, { color: fgMuted }]}>Expiry</Text>
              {expiryBlock}
            </View>
          </View>
        </>
      ) : (
        <>
          <View style={styles.colCheck}>
            <Checkbox checked={selected} label={`Select ${vendor.fullName}`} onChange={onCheck} />
          </View>
          <View style={styles.colVendor}>
            {photo}
            {nameBlock}
          </View>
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
