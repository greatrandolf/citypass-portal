# Feature plan: ID card mayor footer and preview header actions

- **Date:** 2026-11-26
- **Request (with annotated screenshot):** "move the print id card and pass view upper right of the printable id card [preview header]" and "fix layout of the cebu city mayor label — that's their existing ID format, we just added the QR code."

## Goals
1. **Header actions.** "Print ID Card" and "Full Pass View" move from below the card into the top-right of the "Printable ID Card Preview" header, as two square icon buttons (print icon, open-in-new icon) on the same row as the title.
2. **Mayor footer.** The card footer follows the city's existing ID: the signatory block (gold "Nestor Dionson Archival" = `ID_CARD_ISSUER`, then "Cebu City Mayor") sits at the bottom-left, with "Valid Until: …" under it, and the QR tile on the right of the same footer row. No empty gap between the divider and the footer. Same layout in the printed HTML card (`src/utils/id-card-html.ts`).

## Design
- `IdCardPreviewPanel`: header becomes a row — text block (title, subtitle, status badge) on the left, an actions group on the right (`gap: Spacing.sm`, aligned top). Buttons are icon-only with `accessibilityLabel` "Print ID Card" / "Open Full Pass View", tooltip/`title` on web, ≥ 44×44 touch target. Print shows a spinner while printing (keep the `loading` state and "Preparing print…" label for a11y). Full Pass View stays disabled for drafts with the same hint, and keeps `role="link"`. Remove the old actions row below the card (and the `stackActions` prop if no longer needed). On very narrow widths the icons stay on the title row (title may wrap).
- If `packages/ui` `Button` has no icon-only variant, add one (`IconButton` in packages/ui, or a `iconOnly` prop) rather than one-off styling.
- `IdCard`: replace the inline-styled centered issuer block (added by hand, uses an inline style object) with the footer layout: `meta` column = issuer name (accent, `styles.issuer`), title "Cebu City Mayor" (new constant `ID_CARD_ISSUER_TITLE` in id-card-html.ts, body/label style in the card text colour, not mono), then a small gap and the Valid Until line. QR tile right, `alignItems: 'flex-end'`. Compact styles still apply. Keep testIDs.
- Print HTML: same structure inside `<footer class="foot">` (issuer, title, valid until; QR right).

## Acceptance criteria
- **AC1** Print and Full Pass View are icon buttons at the top-right of the preview header; there are no action buttons below the card.
- **AC2** Print still opens the print flow with a loading state; Full Pass View navigates to `/vendors/<id>` and is disabled for drafts; both have accessible names.
- **AC3** The card footer shows, bottom-left: issuer name (gold), "Cebu City Mayor", "Valid Until: <date>"; QR tile bottom-right; no large empty gap above the footer.
- **AC4** The printed HTML card has the same footer content and order.
- **AC5** No horizontal overflow at 320 / 375 / 1440 px; light and dark.
- **AC6** Tests updated/added; jest, `tsc --noEmit`, and `expo lint` pass.
