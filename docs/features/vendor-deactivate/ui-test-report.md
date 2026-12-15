# UI test report: vendor-deactivate (2026-12-11, web, local emulators, synthetic vendor CEB-VND-2026-9946)

| Check | Result | Evidence |
|---|---|---|
| AC1 no ID & QR column; long name not truncated | PASS | "ID & QR" label count 0; "MAXIMILIANO BARTOLOME DELACRUZ-VILLANUEVA" wraps in full (vd-2-checked.png) |
| AC2 Deactivate only on checked rows; confirm dialog | PASS | button absent before checking, present after; dialog names the vendor and ID (vd-3a-after-click.png); Firestore status → revoked |
| AC3 red row, white text, label | PASS | rgb(191,48,48) while previewed; white text; "Deactivated" label (vd-4-deactivated.png) |
| AC4 Restore vendor left of Cancel / Save changes; confirm | PASS | vd-5-editor-restore.png, vd-6-restore-confirm.png; status → active; Restore gone after (vd-7-restored.png) |
| AC5 Vendor ID first, read-only | PASS | "Vendor ID CEB-VND-2026-9946" before Vendor Full Name (vd-5b-editor-top.png) |
| AC7 deactivated not printed | PASS | Print Selected (0), Export disabled, note "1 selected vendor is deactivated and won't be printed." |

Console: three 404s for another seeded vendor's missing emulator photo (pre-existing test data, unrelated).

## Defects
- **D1 (minor)** The Printable ID Card Preview still shows the green "Active" badge for a deactivated vendor (vd-4-deactivated.png). Expected a "Deactivated" badge.
- **D2 (minor)** The Deactivate confirm button uses the primary navy style; a destructive action should use the danger style.

Result: FAIL (D1, D2) → bug-fix cycle 1.

## Retest after fix cycle 1 (2026-12-11)
| Defect | Result | Evidence |
|---|---|---|
| D1 preview badge | FIXED | deactivated vendor: "Deactivated" badge, no "Active" (vd-4-deactivated.png) |
| D2 Deactivate confirm style | FIXED | confirm button rgb(186,26,26) danger fill (vd-3-confirm.png); Restore stays primary |

Full flow re-run: deactivate → Firestore `revoked`, restore → `active`. Result: PASS.

## Amendment A retest (2026-12-11)
| Check | Result | Evidence |
|---|---|---|
| AC9 row colour | PASS | previewed deactivated row rgb(255, 218, 214) (vd-a1-row.png) |
| AC9 editor colour | PASS | open editor rgb(255, 218, 214); name text rgb(147, 0, 10) (vd-a1-editor.png) |
| Flow | PASS | deactivate → revoked, restore → active |

## Amendment B retest (2026-12-11, light theme in browser; dark theme by unit tests)
| Check | Result | Evidence |
|---|---|---|
| AC10 row colours | PASS | deactivated row rgb(214, 58, 58), name text white rgb(255, 255, 255) (vd-b-editor.png, vd-b-row.png) |
| AC10 editor colour | PASS | open editor rgb(255, 218, 214) with dark labels (vd-b-editor.png) |
| AC11 action column | PASS | checked active row: Edit chevron hidden (count 0), full "Deactivate" button (vd-b-checked.png); after deactivation the chevron is back (count 1) and opens the editor with Restore |
| Flow | PASS | deactivate → revoked, restore → active |

Note: an editor already open when its row is then checked loses the chevron; Cancel still closes it.

## Amendment C retest (2026-12-11)
| Check | Result | Evidence |
|---|---|---|
| AC12 row | PASS | rgb(255, 218, 214), name rgb(147, 0, 10) (vd-c-editor.png) |
| AC12 editor | PASS | rgb(255, 218, 214) (vd-c-editor.png) |
| AC13 action + expiry | PASS | Deactivate 105.75 px fits; expiry 1 line; chevron hidden when checked, back after deactivate (vd-c-checked.png) |
| Flow | PASS | deactivate → revoked, restore → active |

## Amendment D retest (2026-12-11)
| Check | Result | Evidence |
|---|---|---|
| AC14 icon-only Deactivate | PASS | 32 px red icon button, no text; chevron hidden when checked (vd-d-checked.png) |
| AC14 expiry | PASS | "Dec 09, 2027" on 1 line, not clipped (scrollWidth ≤ clientWidth) |
| AC12 colours | PASS | row rgb(255, 218, 214), text rgb(147, 0, 10); editor rgb(255, 218, 214) (vd-d-row.png) |
| Flow | PASS | deactivate → revoked, restore → active |

## Amendment E retest (2026-12-11, web, emulators)
| Check | Result | Evidence |
|---|---|---|
| AC15 checked deactivated row | PASS | no Edit chevron (0); orange Restore icon button (1), rgb(254, 182, 79) with person-check icon (vd-e1-restore-icon.png) |
| AC15 unchecked deactivated row | PASS | no chevron, no Restore (empty action cell) |
| AC15 restore flow | PASS | confirmation (vd-e2-restore-confirm.png) → Firestore `active`; chevron back (1) (vd-e3-restored.png) |
| AC16 editing locked | PASS | no way to open the editor while deactivated (no chevron); unit tests cover closing an open editor and the removed footer Restore |
| AC17 backend guard | PASS (unit) | updateVendor / regenerateVendorQr / setVendorPhoto reject revoked with failed-precondition, nothing written (deactivated-vendor-guard.test.ts) |
| Console | PASS | 0 errors |

Known limit: a deactivated row has no keyboard-focusable preview control (row press is pointer-only); the checkbox and Restore button are keyboard-reachable.

## Amendment F retest (2026-12-11, web, emulators; two synthetic vendors: one active, one deactivated)
| Check | Result | Evidence |
|---|---|---|
| AC18 plain "All Vendors" header | PASS | vf-1-plain.png (no box, no chevron at rest) |
| AC18 hover opens menu | PASS | open on hover; All / Active / Deactivated with the current one checked (vf-2-hover-open.png) |
| User fix: fast move keeps it open | PASS | open after a 2-step diagonal move to the last item, and after resting there 1.5 s |
| Auto-hide outside label + menu | PASS | still open 150 ms after leaving, closed at 750 ms |
| AC18/AC19 filtering | PASS | Deactivated → header "Deactivated Vendors", rows [0, 1] (vf-3-deactivated.png); Active → "Active Vendors", rows [1, 0] (vf-4-active.png) |

## Scan result of a deactivated vendor (2026-12-11, emulators)
User request: show Revoked when a deactivated vendor's QR is scanned, on the web page and in the mobile verifier, with the log and captured photo kept for inspection.
| Check | Result | Evidence |
|---|---|---|
| Web `/v#<token>` (phone camera page), vendor deactivated | PASS | "Revoked ID — This ID has been cancelled." with photo/name/details (pp-revoked.png, 390 px) |
| Same card after restore | PASS | "Valid ID — Accredited by Cebu City." |
| Verifier: revoked → "Pass Revoked", action "Report Invalid ID" with note + captured photo | PASS (unit) | already built: citypass scan-status.ts / ResultActions; citypass jest 240/240 in the scan, result and photo suites |
| Backend: verifyPass returns revoked (wins over expired/mismatch); recordScanAction accepts `reported` for revoked | PASS (unit) | scanner.test.ts, callable-logic.test.ts |
| Portal Inspection Reports list/detail show revoked reports | PASS (unit) | Reports / ReportDetail tests |
Not done: a hands-on verifier test on a phone simulator (camera scan + photo capture); mobile testing is held until the user asks.

## Amendment F retest, part 2 (2026-12-11): AC19 empty state, keyboard, compact
| Check | Result | Evidence |
|---|---|---|
| Empty state | PASS | Deactivated + a search matching only the active vendor → "Show All Vendors" button, header still shown (vf-5-empty.png); pressing it → "All Vendors", the matching row back |
| Keyboard | PASS | focus header + Enter opens with focus on the current option; ArrowDown ×2 → Deactivated; Enter picks it and closes; Enter then Escape closes and returns focus to the header |
| Compact 375 px | PASS | status control on its own row (`queue-status-row`); opens on click/tap (vf-6-compact.png) |

## Amendment G retest (2026-12-11, web, emulators)
| Check | Result | Evidence |
|---|---|---|
| AC20 restore unchecks the row | PASS | after confirm: Firestore `active`; checkbox aria-checked=false; Restore 0, Deactivate 0, Edit toggle 1; notice "… was restored." (vd-g-restored-unchecked.png) |
Gates: portal native 1306/1306, web-router, tsc, lint (below). Reviews paused until the usage limit resets (2026-12-13 11:00).
