# Feature plan: expiry calendar picker and expired-QR testing

- **Date:** 2026-11-26
- **Request:** "make update the expiry date into calendar selection. then allow to generate QR Code even if expired so we can test"
- **Scope:** web portal (native keeps a text fallback; mobile testing is deferred per the user).

## Goals

1. **Calendar selection.** The "Accreditation Expiry Date" field (Add vendor dialog and the row edit panel) opens a calendar date picker instead of a free-text `YYYY-MM-DD` box.
2. **Past expiry for testing.** Officers can save a vendor with an expiry date today or in the past, so a signed QR is issued that the scanner's `verifyPass` reports as `expired`. This is a testing aid: it is allowed **only when the portal runs against the Firebase emulators**. On the live project the "Expiry date must be after today" rule stays.

## Design

### Calendar picker
- New `packages/ui/src/DateField/` component with the same label / helper / error / testID API and look as `TextField`.
  - `DateField.web.tsx`: renders a native HTML `<input type="date">` (browser calendar popup), styled with the theme tokens (outline, radius, padding, error colour, focus ring, dark mode via `color-scheme`). Value in/out is `YYYY-MM-DD`; optional `min` / `max`.
  - `DateField.tsx` (native fallback): the existing `TextField` with `YYYY-MM-DD` placeholder and numeric input. No new native dependency.
  - Accessible: the label is associated with the input (`aria-label` or `<label for>`), error is announced (`aria-invalid`, `aria-describedby`).
- `VendorFormFields` uses `DateField` for the expiry field. Helper text becomes "Defaults to 1 year from today". (Date of Birth stays a text field for now.)

### Past expiry (emulator only)
- **Portal:** `validateVendorForm` takes an option `allowPastExpiry`. When true, a past/today expiry is not an error; the form shows a warning helper under the field instead: "This date has passed — the QR will scan as expired (testing only)". The option is true when `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1` (reuse the existing config switch; expose one helper such as `allowPastExpiryForTesting()`).
- **Backend:** `validateVendorFields` (issueVendor and updateVendor) skips the "after today" rule when running in the emulator (`process.env.FUNCTIONS_EMULATOR === "true"`), via a single helper in `lib/config.ts`. Format and required rules still apply. Production behaviour is unchanged.
- The QR is signed on save exactly as today (`updateVendor` re-signs when expiry changes; `issueVendor` signs on issue). The card preview, Full Pass View and verifyPass then show the vendor as expired.
- While editing, the preview's QR placeholder text says "New QR is generated when you save" when the expiry was changed (instead of "…when the ID is issued").

## Acceptance criteria

- **AC1** On web, the expiry field in both the Add vendor dialog and the row edit panel is an `<input type="date">` that opens the browser calendar; picking a date sets the form value to `YYYY-MM-DD`.
- **AC2** The field keeps the label, helper, error and dark-mode styling of other fields; no horizontal overflow at 320 px.
- **AC3** With emulators on, saving a vendor with yesterday's date succeeds, the card shows a QR, the row shows "Expired", and `verifyPass` with that token returns `expired`.
- **AC4** With emulators on, the past-date warning text shows under the field; it is not an error and does not block save.
- **AC5** With emulators off (live config), a past/today expiry still shows "Expiry date must be after today" and is blocked (portal), and `issueVendor` / `updateVendor` reject it (backend, not in emulator).
- **AC6** Editing the expiry shows "New QR is generated when you save" in the preview until saved.
- **AC7** Unit tests cover both validation modes (portal and backend) and the DateField web/native rendering; all existing tests, `tsc --noEmit`, and lint pass in both packages.

## Files
- `citypass-portal/packages/ui/src/DateField/*` (new), `packages/ui` index export
- `citypass-portal/src/screens/vendors/VendorRegistration/VendorFormFields/VendorFormFields.tsx`
- `citypass-portal/src/utils/validation.ts`, `src/hooks/use-vendor-form.ts`, `src/services/firebase/config.ts`
- `citypass-portal/src/utils/id-card-html.ts` / `src/components/IdCard` / `VendorRegistrationScreen.tsx` (placeholder text)
- `citypass-backend/functions/src/lib/validation.ts`, `lib/config.ts`, tests

## Risks
- Past expiry on live would let officers print already-expired IDs; hence the emulator-only gate.
- `<input type="date">` look differs slightly per browser; acceptable for an internal portal.
