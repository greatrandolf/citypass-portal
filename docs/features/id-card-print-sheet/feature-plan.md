> **Reverted (2026-11-26):** after reviewing the 2-faces-per-A4 layout in Chrome's print preview, the user asked to go back to the previous print output. `buildIdCardsHtml` again prints one face per 54 x 85.6 mm page (`@page { size: 54mm 85.6mm; margin: 0; }`), front then back per vendor, with no `.sheet` wrapper or cut guides. The `IdCardLayout` option, `LAYOUT_CSS` and `layout: 'sheet'` in `printCards` were removed, along with their tests. `print-color-adjust: exact` on `.card` and the print.web.ts freeze fix stay. The plan below is kept for history only.

# Feature plan: 2 card faces per printed sheet (default)

- **Date:** 2026-11-26
- **Request:** "update the print pages per sheet from 1 to 2 for the default."
- **Constraint:** a web page cannot set the print dialog's "Pages per sheet". So the print layout itself puts 2 faces on each sheet.
- **Decision (user didn't pick; recommended option):** each sheet = one vendor's front and back side by side at true CR80 size (54 × 85.6 mm), on A4 portrait, centred, with thin light-grey corner/cut guides around each card. Batch: one vendor per sheet, in order. Equivalent to "2 pages per sheet" for front/back pairs, but without scaling.

## Design (src/utils/id-card-html.ts, `buildIdCardsHtml`)
- `@page { size: A4; margin: 10mm; }`.
- Each vendor → `<section class="sheet">` containing `.card.front` and `.card.back` in a row (gap 6 mm), each exactly 54 × 85.6 mm, `print-color-adjust: exact`. `page-break-after: always` on `.sheet` (not the last). Cards themselves no longer break pages.
- Cut guides: 0.2 mm #bbb outline offset 1 mm (or corner marks) so cards can be trimmed; never printed onto the card face.
- Background photo still embedded once (`--card-photo`).
- Keep a `layout` option: `'sheet'` (default) and `'card'` (old one face per 54×85.6 page, for the Fargo card printer); the default used by `printCards` is `'sheet'`. No UI for `'card'` yet (note it as a follow-up).
- print.web.ts copies styles/body from this HTML unchanged; check its `@page` hoisting still works with the new rule.

## Acceptance criteria
- **AC1** Print ID Card produces 1 A4 sheet with front and back side by side at 54 × 85.6 mm each.
- **AC2** Print Selected with N vendors produces N sheets in order.
- **AC3** No face is scaled or clipped; cut guides visible outside the cards; background photo embedded once.
- **AC4** `layout: 'card'` still produces the old card-size pages.
- **AC5** Tests updated/added; jest, tsc, lint pass.

## Amendment B (2026-11-26): front and back side by side on one card-pair page (default)

- **Request:** the user printed the one-face-per-page output with Chrome's "Pages per sheet: 2" and liked the result: each vendor's front and back side by side on one landscape sheet, faces filling the sheet edge to edge with only a thin white gutter, no A4 paper, no browser header or footer. They asked: "can you make default 2 something like this?"
- **Constraint:** a web page cannot set the dialog's pages-per-sheet, so the HTML produces that result with the dialog left at 1. The rejected A4 layout (small cards, cut guides) does not come back.

### Design (`buildIdCardsHtml` in `src/utils/id-card-html.ts`)
- One page rule sized to exactly one front+back pair: `@page { size: 110mm 85.6mm; margin: 0; }` (two 54 mm faces plus a 2 mm white gutter).
- Each vendor is a `<div class="pair">`: `display: flex; flex-direction: row; width: 110mm; height: 85.6mm; gap: 2mm;` white background, containing the front `.card` then the back `.card.back`.
- Page breaks move from `.card` to `.pair`: `page-break-after: always; break-after: page` on every pair except the last (`.pair:last-child` → `auto`); `page-break-inside: avoid; break-inside: avoid` on every pair. Faces no longer break pages.
- Faces stay exactly 54 × 85.6 mm (`flex-shrink: 0`), no outline or cut guides, `print-color-adjust: exact` kept, background photo still declared once as `--card-photo`.
- `print.web.ts` is unchanged: its `@page` hoisting already moves the single rule out of the print media block; the pairs become direct children of the print-only container, so `.pair:last-child` still applies.

### Acceptance criteria
- **B1** Print ID Card with the dialog at 1 page per sheet gives one 110 × 85.6 mm page: front left, back right, 2 mm white gutter, no scaling or clipping.
- **B2** Print Selected with N vendors gives N pages in vendor order, one pair each, no blank trailing page.
- **B3** Exactly one `@page` rule (`110mm 85.6mm`, margin 0); no outline/cut guides; photo embedded once.
- **B4** Tests updated (page rule, N pairs in order, front then back per pair, no outline, photo once, page-break rules, print.web hoisting); jest, `npx tsc --noEmit` and `npx expo lint` pass.
