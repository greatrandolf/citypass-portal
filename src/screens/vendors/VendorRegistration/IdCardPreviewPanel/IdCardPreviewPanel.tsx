import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  defineAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  type AnimationObject,
  type SharedValue,
} from 'react-native-reanimated';

import { Badge, type BadgeVariant } from '@packages/ui/Badge';
import { Card } from '@packages/ui/Card';
import { Icon } from '@packages/ui/Icon';
import { IconButton } from '@packages/ui/IconButton';

import { IdCard } from '@/components/IdCard';
import { IdCardBack } from '@/components/IdCardBack';
import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { IdCardData } from '@/utils/id-card-html';
import { CARD_STATUS_LABEL, type CardStatus } from '@/utils/vendor-display-status';

import { styles } from './styles';

const STATUS_VARIANT: Record<CardStatus, BadgeVariant> = {
  active: 'success',
  'pending-ci': 'warning',
  'expiring-soon': 'warning',
  expired: 'error',
};

export type CardSide = 'front' | 'back';

/** The preview's button that opens the live location dialog (ci-location-live-view D7). */
export const STORE_PHOTO_ACTION_LABEL = 'Store photo';

/** Flip timing: a ~0.45 s ease-in-out half turn around the vertical axis. */
export const FLIP_DURATION_MS = 450;
const FLIP_EASING = Easing.inOut(Easing.cubic);
/**
 * Most turn time one frame may add (a 20 fps floor). A frame that arrives after the main thread was
 * blocked (a queue row press re-renders the queue and the card) slows the turn instead of ending it.
 */
const FLIP_MAX_FRAME_STEP_MS = 50;
/** Distance of the viewer from the card; large enough that the turning edge stays inside the panel. */
const FLIP_PERSPECTIVE = 1200;

export type IdCardPreviewPanelProps = {
  data: IdCardData;
  /** The chip: the expiry status, with Active split into Pending CI / Active (ci-pending-status). */
  status: CardStatus | null;
  /** True for a deactivated vendor (`status: 'revoked'`): a "Deactivated" badge replaces the expiry badge. */
  revoked?: boolean;
  /** True for an unsaved draft: Full Pass View needs an issued ID. */
  isDraft: boolean;
  /** Print ID Card. Omitted (with `onOpenPass`): no action buttons, e.g. in the Add vendor dialog. */
  onPrint?: () => void;
  isPrinting?: boolean;
  /** Open Full Pass View. Omitted (with `onPrint`): no action buttons. */
  onOpenPass?: () => void;
  /**
   * "Store photo" next to Print ID Card (ci-location-live-view D7): opens the live location dialog
   * for the previewed vendor. Shown only with `onPrint`; disabled for a draft (no issued ID).
   */
  onOpenLocation?: () => void;
  /**
   * Controlled side. When passed, the flip button and card press only call `onSideChange` and the
   * panel shows (and animates to) whatever `side` it is given. When omitted the panel keeps its own
   * side, starting on the front.
   */
  side?: CardSide;
  /** Called with the opposite side when the officer flips the card (button or card press). */
  onSideChange?: (side: CardSide) => void;
  /**
   * Test ID prefix for a second panel on screen (e.g. `add-preview` gives `add-preview-panel`,
   * `-status`, `-actions`, `-flip`, `-sides`, `-front`, `-back`). Omitted: the page's IDs
   * (`id-card-preview-panel`, `card-status`, `id-card-flip`, …), unchanged.
   */
  testIDPrefix?: string;
};

type PanelTestIDs = Record<'panel' | 'status' | 'actions' | 'print' | 'location' | 'openPass' | 'flip' | 'sides' | 'front' | 'back', string>;

/** The page preview's IDs (no prefix): kept exactly as they were before prefixes existed. */
const DEFAULT_TEST_IDS: PanelTestIDs = {
  panel: 'id-card-preview-panel',
  status: 'card-status',
  actions: 'id-card-preview-actions',
  print: 'id-card-print',
  location: 'id-card-location',
  openPass: 'id-card-open-pass',
  flip: 'id-card-flip',
  sides: 'id-card-sides',
  front: 'id-card-front',
  back: 'id-card-back',
};

function panelTestIDs(prefix: string | undefined): PanelTestIDs {
  if (!prefix) return DEFAULT_TEST_IDS;
  return {
    panel: `${prefix}-panel`,
    status: `${prefix}-status`,
    actions: `${prefix}-actions`,
    print: `${prefix}-print`,
    location: `${prefix}-location`,
    openPass: `${prefix}-open-pass`,
    flip: `${prefix}-flip`,
    sides: `${prefix}-sides`,
    front: `${prefix}-front`,
    back: `${prefix}-back`,
  };
}

export function IdCardPreviewPanel({
  data,
  status,
  revoked = false,
  isDraft,
  onPrint,
  isPrinting = false,
  onOpenPass,
  onOpenLocation,
  side: controlledSide,
  onSideChange,
  testIDPrefix,
}: IdCardPreviewPanelProps) {
  const theme = useTheme();
  const ids = panelTestIDs(testIDPrefix);
  // Preview only: printing always outputs both sides.
  const [internalSide, setInternalSide] = useState<CardSide>('front');
  const isControlled = controlledSide !== undefined;
  const side = controlledSide ?? internalSide;
  // Both sides stay laid out (the inactive one hidden on top) and the back takes the front's
  // measured height, so the two match and toggling does not resize the panel.
  const [frontHeight, setFrontHeight] = useState<number>();
  const onFrontLayout = (e: LayoutChangeEvent) => setFrontHeight(e.nativeEvent.layout.height);
  // Card rotation in degrees: 0 = front facing the viewer, 180 = turned over to the back.
  // Starts at the initial side, so a controlled panel mounted on the back does not turn on mount.
  const rotation = useSharedValue(side === 'back' ? 180 : 0);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    const target = side === 'back' ? 180 : 0;
    // Nothing to turn (e.g. on mount): don't start an animation frame loop.
    if (rotation.get() === target) return;
    rotation.set(reduceMotion ? target : withFlipTurn(target));
  }, [side, reduceMotion, rotation]);
  const flip = () => {
    const next: CardSide = side === 'front' ? 'back' : 'front';
    if (!isControlled) setInternalSide((s) => (s === 'front' ? 'back' : 'front'));
    onSideChange?.(next);
  };
  return (
    <Card style={styles.root} testID={ids.panel}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text accessibilityRole="header" style={[Typography.titleLgDisplay, { color: theme.onSurface }]}>
            Printable ID Card Preview
          </Text>
          <Text style={[Typography.labelMd, styles.subtitle, { color: theme.onSurfaceVariant }]}>
            100 × 150 mm • 300 DPI
          </Text>
          {revoked ? (
            <Badge variant="error" label="Deactivated" testID={ids.status} />
          ) : status ? (
            <Badge variant={STATUS_VARIANT[status]} label={CARD_STATUS_LABEL[status]} testID={ids.status} />
          ) : (
            <Badge variant="neutral" label="No expiry" testID={ids.status} />
          )}
        </View>
        {onPrint || onOpenPass ? (
          <View style={styles.actions} testID={ids.actions}>
            {onPrint ? (
              <IconButton
                icon="print"
                label="Print ID Card"
                variant="primary"
                loading={isPrinting}
                loadingLabel="Preparing print…"
                onPress={onPrint}
                testID={ids.print}
              />
            ) : null}
            {onPrint && onOpenLocation ? (
              <IconButton
                icon="storefront"
                label={STORE_PHOTO_ACTION_LABEL}
                variant="outline"
                disabled={isDraft}
                accessibilityHint={isDraft ? 'Issue the ID first' : undefined}
                onPress={onOpenLocation}
                testID={ids.location}
              />
            ) : null}
            {onOpenPass ? (
              <IconButton
                icon="open-in-new"
                label="Open Full Pass View"
                variant="outline"
                role="link"
                disabled={isDraft}
                accessibilityHint={isDraft ? 'Issue the ID first' : undefined}
                onPress={onOpenPass}
                testID={ids.openPass}
              />
            ) : null}
          </View>
        ) : null}
      </View>
      <View style={styles.stack}>
        {/* Pointer shortcut only: the floating flip button is the accessible flip control. */}
        <Pressable onPress={flip} accessible={false} focusable={false} style={styles.sides} testID={ids.sides}>
          <CardFace face="front" hidden={side !== 'front'} rotation={rotation}>
            <IdCard data={data} onLayout={onFrontLayout} testID={ids.front} />
          </CardFace>
          <CardFace face="back" hidden={side !== 'back'} rotation={rotation}>
            <IdCardBack data={data} style={frontHeight ? { minHeight: frontHeight } : null} testID={ids.back} />
          </CardFace>
        </Pressable>
        <FlipButton side={side} onPress={flip} testID={ids.flip} />
      </View>
    </Card>
  );
}

type FlipTurnAnimation = AnimationObject<number> & {
  current: number;
  toValue: number;
  startValue: number;
  /** Turn time played so far, in ms. */
  elapsed: number;
  /** Latest frame time seen. */
  lastTimestamp: number;
};

/**
 * The card's turn to `toValue` degrees: FLIP_DURATION_MS of eased motion, counted frame by frame.
 * Each frame adds the time since the previous frame, clamped to [0, FLIP_MAX_FRAME_STEP_MS]. So
 * `withTiming`'s wall-clock timeline is not used, because a main-thread block cannot skip the turn
 * (BUG-1):
 * - A browser can hand the first frame after a long update the time of a frame from before it.
 *   `withTiming` then starts its clock in the past. Here that frame adds 0 ms.
 * - A long task while the card is turning (e.g. after a queue row press) makes `withTiming` jump
 *   to the end. Here that frame adds at most FLIP_MAX_FRAME_STEP_MS.
 */
function withFlipTurn(toValue: number): number {
  'worklet';
  return defineAnimation<FlipTurnAnimation>(toValue, () => {
    'worklet';
    return {
      toValue,
      current: toValue,
      startValue: toValue,
      elapsed: 0,
      lastTimestamp: 0,
      onStart: (animation: FlipTurnAnimation, value: number, now: number) => {
        animation.startValue = value;
        animation.current = value;
        animation.elapsed = 0;
        animation.lastTimestamp = now;
      },
      onFrame: (animation: FlipTurnAnimation, now: number) => {
        const step = Math.min(Math.max(now - animation.lastTimestamp, 0), FLIP_MAX_FRAME_STEP_MS);
        animation.lastTimestamp = Math.max(now, animation.lastTimestamp);
        animation.elapsed += step;
        const t = Math.min(animation.elapsed / FLIP_DURATION_MS, 1);
        animation.current = animation.startValue + (animation.toValue - animation.startValue) * FLIP_EASING(t);
        return t >= 1;
      },
    };
  }) as unknown as number;
}

type FlipButtonProps = { side: CardSide; onPress: () => void; testID: string };

/**
 * Round "flip camera" style button floating over the card's top-right corner (see
 * `styles.flipButton`), clear of the card text. A sibling of the faces, so it never rotates.
 * Fixed colours, like the card.
 */
function FlipButton({ side, onPress, testID }: FlipButtonProps) {
  const [hovered, setHovered] = useState(false);
  const label = side === 'front' ? 'Show back of card' : 'Show front of card';
  const ref = useRef<ComponentRef<typeof View>>(null);
  // react-native-web does not forward `title`; set it on the DOM node after mount (SSR-safe), as IconButton does.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = ref.current as unknown as { setAttribute?: (k: string, v: string) => void } | null;
    node?.setAttribute?.('title', label);
  }, [label]);
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={side === 'front' ? 'Showing front' : 'Showing back'}
      style={({ pressed }) => [styles.flipButton, (pressed || hovered) && styles.flipButtonActive]}
      testID={testID}>
      <Icon name="flip" size={22} color={FLIP_BUTTON_ICON} />
    </Pressable>
  );
}

/** Fixed (not themed) icon colour, on the button's fixed dark fill. */
const FLIP_BUTTON_ICON = '#FFFFFF';

type CardFaceProps = {
  face: CardSide;
  hidden: boolean;
  /** Shared card rotation in degrees (0 = front up, 180 = back up). */
  rotation: SharedValue<number>;
  children: ReactNode;
};

/**
 * One side of the card. Both sides turn together around the Y axis, the back offset by 180°.
 * Each side is shown only while it faces the viewer (opacity swaps at the 90° edge-on midpoint, on
 * top of `backfaceVisibility: 'hidden'`), so no mirrored text and no frame with both sides.
 * The hidden side keeps its layout but is inert and not announced.
 */
function CardFace({ face, hidden, rotation, children }: CardFaceProps) {
  const animatedStyle = useAnimatedStyle(() => {
    const deg = rotation.get();
    const facing = face === 'front' ? deg <= 90 : deg > 90;
    return {
      opacity: facing ? 1 : 0,
      transform: [{ perspective: FLIP_PERSPECTIVE }, { rotateY: `${face === 'front' ? deg : deg - 180}deg` }],
    };
  });
  return (
    <Animated.View
      style={[styles.face, hidden ? styles.hiddenFace : null, animatedStyle]}
      aria-hidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      pointerEvents={hidden ? 'none' : 'auto'}>
      {children}
    </Animated.View>
  );
}
