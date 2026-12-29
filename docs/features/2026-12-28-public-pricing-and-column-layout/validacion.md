# Validation: Public pricing and column layout

[Plan](plan.md) | [Requirements](requerimientos.md) | **Validation** | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and executed evidence

Implementation verified on 2026-12-28 in Windows PowerShell (local session date). Tests used synthetic fixtures and local MongoDB; no production data or deployment was used.

| Check | Command or environment | Observed result |
| --- | --- | --- |
| SharedTypes | `corepack pnpm --filter './packages/sharedtypes' exec tsup --clean` | Build passed. |
| Backend | `npm run typecheck`, focused `npx --no-install eslint`, and `node --import tsx --test --test-name-pattern=…` over `logicalRuleCompiler`, `userViewPreference`, `indicatorQueryService`, `endpointGovernance` and `itemTypeReadFilter` | 33 selected cases passed. MongoDB returned `135.60` in the report and in the viewer service, preserved zero, rejected missing/invalid rates as null, used the updated legacy rule and retained a custom formula. Preference cases covered legacy reads, deduplication, source/user isolation, reset and preservation of formatting settings. |
| Frontend | `npm run typecheck`, `npx --no-install next build --turbopack`, focused ESLint, `node --test tests\dataTable.test.cjs tests\featureDocs.test.cjs`, and the item listing test in `tests\reportAdvancedFiltersModal.test.cjs` | Typecheck and build passed; 56 table/docs cases passed and the targeted report flow passed. The report test opens the shared picker, shows and moves a column, verifies displayed order and asserts the saved payload. |
| DATABI UI rules | `npm --prefix apps\databi-client run audit:ui`; targeted audit plus a `git show HEAD` comparison of the locale file | No new findings. The full diff audit is still nonzero because it reports 57 existing ellipsis findings in the locale file (58 at baseline; the picker placeholder was fixed). |
| Browser | Playwright/Chromium with the real picker and percent input in a local fixture, `1280×800` and `390×844` | Checked modal bounds, desktop keyboard and mobile touch reordering, editing `13` to `20` without rescaling, cancel, hide, apply, reopen and restore. No uncaught page errors. |
| Documentation | `node --test tests\featureDocs.test.cjs` in each workspace, local link check and `git diff --check` | All 6 documentation tests passed, link targets and unique index links were verified, and there were no whitespace errors. |

## Acceptance matrix

| Check | FE evidence | BE and SharedTypes evidence | Status |
| --- | --- | --- | --- |
| Public pricing and percentages | Local input and formatter tests passed | Default, legacy, custom, zero, missing/invalid and viewer/report parity passed | Excel round trip and authenticated edit/reopen not run |
| Column layout | Picker, schema-key reconciliation and article-report integration passed | Existing preference persistence, isolation and route governance passed | Authenticated reload and visual coverage of every dynamic report mode not run |
| Visual and compatibility gate | Real components verified in isolated browser at both sizes | No API endpoints or business audit actions added | Full authenticated dashboard/reference comparison, export and print not run |

## Remaining validation

- Verify authenticated viewer and report workflows with test accounts at both viewport sizes, including saved layout after reload, group/pivot/comparison/hierarchy modes, loading transitions, and export/print.
- Exercise the existing Excel round trip with known percentage-point values. No spreadsheet handling was changed.
- An unfiltered backend run had one separate failure in the “items without sales” suite: its test expected `$group` as the first aggregation stage. It is not part of the passing targeted result above.

## Calculation tooltip follow-up

- Client and server typechecks and the SharedTypes build passed. The focused client run (`node --test tests\dataTable.test.cjs tests\featureDocs.test.cjs`) passed 57 tests, including the localized default and custom formula copy. The server run (`node --import tsx --test tests\reportRegistry.test.ts tests\itemTypeReadFilter.test.ts`) passed 34 tests, including the effective default and custom report metadata.
- Local Chromium verified hover on the real table header tooltip at `1280×800` and `390×844`. An authenticated browser session was not exercised.

## Column drag-and-drop follow-up

- In local Chromium, dragging the handle across two rows at `1280×800` and tapping an arrow at `390×844` both applied the expected order in the actual shared picker. The fixture did not exercise authenticated persistence; drag-and-drop uses the existing apply flow.

### Animated reordering and single move menu

- Client typecheck, focused ESLint and the two targeted picker/report tests passed. The focused UI audit reported zero findings in the picker; the full diff audit still reports the 57 existing locale findings above.
- In local Chromium with the shared picker, native drag at `1280×800` and tapping the move menu at `390×844` applied the expected order, announced the new position and triggered transform-only row animation. Reduced motion skipped that animation, and the fixture displayed the hidden-column label.
- The browser fixture did not exercise authenticated persistence or compare the full live dashboard against the reference views.

### Live sortable preview

- In the shared picker fixture at `1280×800`, Chromium verified that the held tile followed the pointer before release, that tiles shifted in both directions with a transform transition, and that retreating restored their preview positions. The list scrolled near its edge; releasing outside cleared the preview, and releasing inside staged the expected order for Apply.
- At `390×844`, the touch move menu still staged and applied the expected order. Reduced motion retained direct drag feedback without a sibling transition.
- Client typecheck, focused ESLint, all 55 data-table tests and the targeted report integration passed. The focused picker audit found zero errors; the full diff audit still reported the 57 existing locale findings. Authenticated reload was not re-tested.

### Visible move buttons

- In the shared picker fixture, Chromium verified that the visible arrows worked by keyboard and click at `1280×800` and by touch at `390×844` with 44 px targets. Both viewports verified disabled directions at the list boundaries, the position announcement, and the order sent by Apply.
- Client typecheck, focused ESLint, the drag draft regression and the targeted report save test passed. The picker audit remained clear; the full diff audit still reported the 57 existing locale findings. Authenticated reload was not re-tested.

### Consecutive pointer drags

- In the shared picker fixture at `1280×800`, Chromium reproduced a wrong second grab when the previous drop animation was paused at its first frame. With the fix, a pointer drop committed its preview without a second animation; the next grab selected the intended row and Apply received the exact order after two consecutive moves. The touch arrow still worked at `390×844`.
- Client typecheck, focused ESLint, the consecutive-drag draft regression and the targeted report save test passed. The picker audit was clear; the full diff audit still reported the existing locale findings. Authenticated reload was not re-tested.
