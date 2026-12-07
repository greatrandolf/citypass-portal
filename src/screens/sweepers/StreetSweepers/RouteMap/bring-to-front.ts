/** Layer stacking that keeps keyboard focus (no Leaflet import; unit-tested). */

type Stackable = { bringToFront(): unknown } | null | undefined;
type Focusable = { focus(options?: FocusOptions): void };

/**
 * Brings `layers` to the front, in order. Leaflet does this by re-appending each SVG path, and a
 * browser blurs an element that is moved in the DOM, so focus on `focusTarget` (the selected line,
 * just chosen with Enter or Space) would fall to `<body>`. If it had focus, it gets it back.
 */
export function bringToFrontKeepingFocus(
  layers: readonly Stackable[],
  focusTarget: Focusable | null | undefined,
  doc: { activeElement: unknown } | undefined = typeof document === 'undefined' ? undefined : document,
): void {
  const hadFocus = !!focusTarget && doc?.activeElement === focusTarget;
  for (const layer of layers) layer?.bringToFront();
  if (hadFocus && doc?.activeElement !== focusTarget) focusTarget.focus({ preventScroll: true });
}
