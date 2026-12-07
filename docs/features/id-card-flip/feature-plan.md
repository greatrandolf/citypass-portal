# Feature plan: flip animation for the ID card preview

- **Date:** 2026-11-26
- **Request:** "make the printable id card preview flip animation to the back portion" (screenshot of the preview panel with the Front/Back toggle).

## Design
- In `IdCardPreviewPanel`, switching Front ↔ Back turns the card over like a physical card: a 3D rotation around the vertical (Y) axis, front 0° → back 180°, with perspective (~1200), ~450 ms, ease-in-out (`Easing.inOut(Easing.cubic)`), using Reanimated 4 (`react-native-reanimated` 4.7.1, already installed; shared value + `useAnimatedStyle`, `withTiming`).
- Both faces stay mounted in the same stacked container (the existing `id-card-sides` setup, which already keeps the back at the front's height). Front face: `rotateY(θ)`; back face: `rotateY(θ + 180°)`; both `backfaceVisibility: 'hidden'`. On web make sure `transform-style`/backface hiding actually works with react-native-web (verify; if backface-visibility isn't honoured, swap face opacity at the 90° midpoint instead).
- Clicking/tapping the card itself also flips it (Pressable around the card, `accessibilityRole="button"`, label "Show back of card"/"Show front of card"); the SegmentedControl stays and stays in sync.
- Accessibility: the face that isn't showing is hidden from screen readers (`aria-hidden`, `importantForAccessibility="no-hide-descendants"`) and is not interactive. Reduced motion (`useReducedMotion()` from Reanimated) → no rotation, instant switch.
- Printing, Full Pass View and the card components themselves are unchanged. Live edits still update both faces.

## Acceptance criteria
- **AC1** Toggling Back rotates the card over to show the back; toggling Front rotates it back. No mirrored text at rest, no flash of both faces.
- **AC2** Clicking the card flips it; the Front/Back control reflects the shown side.
- **AC3** Card size doesn't jump during or after the flip (front and back same height); no horizontal overflow at 320/375/1440 px; the rotating card isn't clipped by the panel in an ugly way (perspective keeps it within the panel).
- **AC4** With reduced motion on, the switch is instant.
- **AC5** Hidden face not exposed to assistive tech; tests updated/added; jest, `tsc --noEmit`, `expo lint` pass; web export (SSR) still builds.

## Amendment A (2026-11-26): floating flip button replaces the Front / Back toggle
- **Request:** annotated screenshot: remove the Front / Back SegmentedControl above the card; put a floating round icon button over the card's top-right corner, like a camera app's flip-camera button.
- **Change:**
  - Remove the `SegmentedControl` usage and import from `IdCardPreviewPanel` (the shared component stays in `packages/ui`). Header-to-card spacing stays the panel's normal gap.
  - New icon `flip` in `packages/ui/src/Icon/icons.ts`: SF Symbol `arrow.triangle.2.circlepath`, Material `flip_camera_android` (present in expo-symbols' web/Android Material Symbols map).
  - Floating button: 44×44 circle, absolutely positioned ~12 px inside the top-right corner of the card stack, rendered as a sibling above the faces (does not rotate). Fixed colours: translucent dark fill (`rgba(0,0,0,0.45)`, darker on hover/press), thin translucent white border, white icon. Visible web focus ring (global `:focus-visible` outline).
  - Accessibility: `accessibilityRole="button"`, label "Show back of card" / "Show front of card", hint "Showing front" / "Showing back"; web tooltip via `title` (as `IconButton`). It flips with the existing Reanimated animation (reduced motion still instant).
  - Clicking the card still flips it for pointer users, but the card wrapper is no longer an accessible button (`accessible={false}`, `focusable={false}`), so screen readers read the visible face and the floating button is the single control.
  - Unchanged: equal face heights, hidden-face aria handling, reduced motion, print / Full Pass View.
- **Acceptance criteria (replace AC2):**
  - **AC2a** The Front / Back control is gone; a single floating flip button over the card's top-right corner flips the card each press, and its label/hint reflect the shown side.
  - **AC2b** The button does not rotate with the card and is readable over both faces; hover/press darken it; keyboard focus shows a ring on web.
  - **AC2c** Clicking the card still flips it; the card wrapper is not exposed as a button or focusable.
