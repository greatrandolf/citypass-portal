import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  Text,
  View,
  type HostInstance,
  type KeyDownEvent,
  type PointerEvent,
} from 'react-native';

import { Icon } from '@packages/ui/Icon';
import { Popover } from '@packages/ui/Popover';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { VENDOR_STATUS_FILTERS, vendorStatusLabel, type VendorStatusFilter } from '@/utils/vendor-status-filter';

import { STATUS_MENU_WIDTH, styles } from './styles';

/**
 * Web: after the mouse leaves the header, the hover bridge and the menu, the menu closes this long
 * later. Re-entering any of them cancels the close, so quick or diagonal moves never close it.
 */
export const STATUS_MENU_CLOSE_DELAY_MS = 350;

/** Accessible name of the status options group. */
export const STATUS_FILTER_LABEL = 'Filter by vendor status';

const NAV_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Home', 'End']);

export type VendorStatusMenuProps = {
  value: VendorStatusFilter;
  onChange: (next: VendorStatusFilter) => void;
  /** The trigger's test ID; the options are `${testID}-option-<value>`, the panel `${testID}-menu`. */
  testID?: string;
};

/** Minimal DOM surface used on web (react-native-web host nodes are DOM elements). */
type DomNode = { contains: (other: unknown) => boolean };

function isDomNode(node: unknown): node is DomNode {
  return typeof node === 'object' && node !== null && typeof (node as DomNode).contains === 'function';
}

/**
 * The "Vendor" column header of the batch queue, as a status filter (vendor-deactivate Amendment F).
 * Reads as plain header text ("All Vendors", "Active Vendors", "Deactivated Vendors"); a small chevron
 * shows on hover, focus or while open.
 *
 * Web: hovering opens a small menu right under the header. The label, an invisible bridge and the menu
 * form one hover region: the menu stays open while the mouse is anywhere in it, and closes
 * `STATUS_MENU_CLOSE_DELAY_MS` after the mouse leaves the whole region (re-entering cancels that). A press, Enter, Space or Arrow Down also opens it
 * and pins it open until an option is chosen, the header is pressed again, Escape, Tab away or a press
 * outside. Options are radios (the current one checked); arrows, Home and End move between them.
 * The menu is inline (not a Modal) so hovering it does not leave the header's hover area.
 *
 * iOS/Android: a press opens the same options in an anchored Popover.
 */
export function VendorStatusMenu({ value, onChange, testID = 'vendor-status-filter' }: VendorStatusMenuProps) {
  const t = useTheme();
  const web = Platform.OS === 'web';
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  /** Opened by a press or key: hover-out does not close it. */
  const pinned = useRef(false);
  /** Opened from the keyboard: focus the checked option once it renders. */
  const focusOnOpen = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const root = useRef<HostInstance>(null);
  const trigger = useRef<HostInstance>(null);
  const optionRefs = useRef(new Map<VendorStatusFilter, HostInstance>());
  const label = vendorStatusLabel(value);

  const cancelClose = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }, []);

  const close = useCallback(
    (restoreFocus = false) => {
      cancelClose();
      pinned.current = false;
      focusOnOpen.current = false;
      setOpen(false);
      if (restoreFocus) trigger.current?.focus();
    },
    [cancelClose],
  );

  useEffect(() => cancelClose, [cancelClose]);

  const hoverOpen = () => {
    cancelClose();
    setOpen(true);
  };
  const hoverClose = () => {
    if (pinned.current) return;
    cancelClose();
    closeTimer.current = setTimeout(() => close(), STATUS_MENU_CLOSE_DELAY_MS);
  };

  const focusChecked = () => {
    focusOnOpen.current = false;
    (optionRefs.current.get(value) ?? optionRefs.current.get(VENDOR_STATUS_FILTERS[0]))?.focus();
  };

  const onPressTrigger = () => {
    if (open && pinned.current) {
      close();
      return;
    }
    cancelClose();
    pinned.current = true;
    setOpen(true);
    // An already hover-opened menu re-renders nothing; focus the option now for keyboard users.
    if (open && focusOnOpen.current) focusChecked();
  };

  // Web: keyboard opening starts on the checked option.
  useEffect(() => {
    if (!open || !web || !focusOnOpen.current) return;
    focusChecked();
    // Only when the menu opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Web: a press outside the header and its menu closes a pinned menu.
  useEffect(() => {
    if (!open || !web || typeof document === 'undefined') return;
    const onPointerDown = (event: Event) => {
      const node: unknown = root.current;
      if (isDomNode(node) && node.contains(event.target)) return;
      close();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open, web, close]);

  const choose = (next: VendorStatusFilter) => {
    onChange(next);
    close(web);
  };

  const onTriggerKeyDown = (e: KeyDownEvent) => {
    const key = e.nativeEvent.key;
    if (key === 'Enter' || key === ' ' || key === 'Spacebar') {
      // react-native-web runs onPress for these (on key up); start on the checked option.
      focusOnOpen.current = true;
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      e.preventDefault();
      focusOnOpen.current = true;
      if (open) focusChecked();
      else {
        pinned.current = true;
        setOpen(true);
      }
    }
  };

  const onOptionKeyDown = (index: number, e: KeyDownEvent) => {
    const key = e.nativeEvent.key;
    if (key === ' ' || key === 'Spacebar') {
      // react-native-web activates a radio on Enter only; Space is handled here.
      e.preventDefault();
      choose(VENDOR_STATUS_FILTERS[index]);
      return;
    }
    if (!NAV_KEYS.has(key)) return;
    e.preventDefault();
    const last = VENDOR_STATUS_FILTERS.length - 1;
    const target =
      key === 'Home' ? 0 : key === 'End' ? last : key === 'ArrowDown' ? Math.min(index + 1, last) : Math.max(index - 1, 0);
    optionRefs.current.get(VENDOR_STATUS_FILTERS[target])?.focus();
  };

  // Escape from the header or an option closes the menu and returns focus to the header.
  const onRootKeyDown = (e: KeyDownEvent) => {
    if (e.nativeEvent.key !== 'Escape' || !open) return;
    e.preventDefault();
    close(true);
  };

  // Tab (or any focus move) out of the header and its menu closes the menu.
  const onRootBlur = (e: { nativeEvent: unknown }) => {
    if (!web || !open) return;
    const next = (e.nativeEvent as { relatedTarget?: unknown }).relatedTarget;
    const node: unknown = root.current;
    // No next target (e.g. a press on the menu's padding): the outside-press listener decides.
    if (!next || (isDomNode(node) && node.contains(next))) return;
    close();
  };

  // One hover region: the root wraps the label, the invisible bridge and the menu, so `pointerleave`
  // fires only once the mouse has left all of them (moving from the label into the menu never leaves
  // it). Mouse only: touch and pen use the press path, so a tap does not open and toggle in one go.
  const onRegionPointerEnter = (e: PointerEvent) => {
    if (e.nativeEvent.pointerType === 'mouse') hoverOpen();
  };
  const onRegionPointerLeave = (e: PointerEvent) => {
    if (e.nativeEvent.pointerType === 'mouse') hoverClose();
  };

  const options = VENDOR_STATUS_FILTERS.map((option, index) => {
    const checked = option === value;
    return (
      <Pressable
        key={option}
        ref={(node) => {
          if (node) optionRefs.current.set(option, node);
          else optionRefs.current.delete(option);
        }}
        testID={`${testID}-option-${option}`}
        accessibilityRole="radio"
        accessibilityState={{ checked }}
        // react-native-web does not derive aria-checked from accessibilityState.
        {...(web ? { 'aria-checked': checked } : {})}
        onPress={() => choose(option)}
        onKeyDown={web ? (e: KeyDownEvent) => onOptionKeyDown(index, e) : undefined}
        style={({ pressed, hovered: over }: { pressed: boolean; hovered?: boolean }) => [
          styles.statusOption,
          (pressed || over || checked) && { backgroundColor: t.surfaceContainerHigh },
        ]}>
        <Text style={[Typography.bodyMd, styles.statusOptionText, { color: checked ? t.primary : t.onSurface }]}>
          {vendorStatusLabel(option)}
        </Text>
        {checked ? <Icon name="check" size={18} color={t.primary} /> : <View style={styles.statusOptionCheck} />}
      </Pressable>
    );
  });

  const showChevron = hovered || focused || open;

  return (
    <View
      ref={root}
      testID={`${testID}-root`}
      onPointerEnter={web ? onRegionPointerEnter : undefined}
      onPointerLeave={web ? onRegionPointerLeave : undefined}
      style={styles.statusRoot}
      onKeyDown={web ? onRootKeyDown : undefined}
      onBlur={web ? onRootBlur : undefined}>
      <Pressable
        ref={trigger}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${STATUS_FILTER_LABEL.toLowerCase()}`}
        accessibilityHint="Choose All, Active, Pending CI or Deactivated vendors"
        accessibilityState={{ expanded: open }}
        // react-native-web 0.21 does not map `accessibilityState` to ARIA; set it directly.
        aria-expanded={open}
        aria-haspopup={web ? true : undefined}
        onPress={onPressTrigger}
        onKeyDown={web ? onTriggerKeyDown : undefined}
        // The label's own hover only shows the chevron; opening and closing follow the whole region.
        onHoverIn={web ? () => setHovered(true) : undefined}
        onHoverOut={web ? () => setHovered(false) : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.statusTrigger}>
        <Text style={[Typography.labelMd, styles.headLabel, { color: t.onSurfaceVariant }]}>{label}</Text>
        <View style={[styles.statusChevron, !showChevron && styles.statusChevronHidden]} testID={`${testID}-chevron`}>
          <Icon name="expand-more" size={16} color={t.onSurfaceVariant} />
        </View>
      </Pressable>
      {web ? (
        open ? (
          <>
            {/*
              Invisible hover bridge: under the header text and as wide as the menu, so a diagonal move
              from the text toward an item stays inside the hover area. The trigger paints above it.
            */}
            <View
              testID={`${testID}-hover-bridge`}
              style={styles.statusBridgeWeb}
            />
            {/* Hover area: starts flush under the header (no dead gap); its top padding is transparent. */}
            <View
              testID={`${testID}-hover-area`}
              style={styles.statusHoverAreaWeb}>
              <View
                testID={`${testID}-menu`}
                role="radiogroup"
                aria-label={STATUS_FILTER_LABEL}
                style={[
                  styles.statusPanel,
                  styles.statusPanelShadowWeb,
                  { backgroundColor: t.surfaceContainerLowest, borderColor: t.outlineVariant },
                ]}>
                {options}
              </View>
            </View>
          </>
        ) : null
      ) : (
        <Popover
          visible={open}
          onRequestClose={() => close()}
          anchorRef={trigger}
          width={STATUS_MENU_WIDTH}
          accessibilityLabel={STATUS_FILTER_LABEL}
          testID={`${testID}-menu`}
          panelStyle={styles.statusPanel}>
          <View role="radiogroup" aria-label={STATUS_FILTER_LABEL}>
            {options}
          </View>
        </Popover>
      )}
    </View>
  );
}
