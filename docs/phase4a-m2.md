# Phase 4A Milestone 2 — Design system and workspace shell

The shared design foundation and responsive shells are implemented. Rendering/export acceptance remains red; this is a bounded review milestone, not production readiness.

**Stacked PR:** based on `feat/phase4a-m1-foundation` at `d784f3e2ff66fc434eca1f1770f3317512cd05ae`, not the application branch. Milestone 1 is still PR #1. Review/merge that first; then retarget this PR to `arena/33320214-flint-studio` as appropriate. Nothing has been merged.

## Changes implemented / bugs resolved

- Added a shared charcoal surface ladder, platform sans typography, tabular timecodes, restrained warm-neutral action/focus tokens, and explicit hover, pressed, selected, disabled, focus-visible and reduced-motion states.
- Removed permanent workspace wordmark, unconditional `SAVED` badge and the Fit button with no handler. Actual preview fitting now uses composition aspect ratio and available container space.
- Added persistent named Browser/Inspector switches, replacing floating reopen controls. Phone gets exclusive drawers with named dialog semantics, keyboard focus containment, Escape/close dismissal, focus return and inert background editing controls. Tablet gets one useful-width dock; desktop retains two independent docks. Resize reconciles shell defaults without replacing composition state.
- Turned the inert Menu button into a native File actions disclosure with real Open, Save and Diagnostics routes. Open/Save remain direct on larger screens; phone uses the disclosure.
- Kept one playback row. Removed the duplicate phone toolbar only after mapping Media/Edit to the panel switches, Add to timeline Add and Play to the transport.
- Bounded dialogs and long toolbars to the viewport; overflow stays inside the relevant toolbar. Preserved dense existing controls rather than removing advanced functionality.
- Standardized favorite, close and transform-key buttons on existing Lucide icons; added accessible names/pressed states. The visual pass caught stretched/rotated keyframe hit targets; they now use rectangular targets with diamond icons, covered by a regression test.

## Files modified

`DESIGN.md`, `src/main.tsx`, `src/workspace.tsx`, `src/shell.css`, `src/workspaceShell.ts`, `tests/e2e/shell.spec.ts`, `docs/phase4a-m2.md`.

No dependency, serialization, renderer, media-processing or export-engine changes.

## Features preserved / parity contracts

| Existing action family | New shell access / validation |
|---|---|
| Browser: composition/media, effects, fonts, transitions, assets | Existing panels/handlers retained; all five tabs exercised at all four requested sizes |
| Inspector: transform, keys, effects, masks and other layer-specific tools | Existing inspector retained; reachable through named switch; add-key and effect-select checked at all four sizes |
| Add / undo / redo | Existing timeline Add and history retained; 1 → 0 → 1 text round trip remains passing; unavailable undo/redo now honestly disabled |
| Frame navigation, trim, split, transform keys | Existing handlers retained; M1 saved-timing contract still passes |
| Version-1 save/open | Existing format retained; M1 effects/masks/keys/nested/audio/transition metadata contract still passes |
| Advanced actions | Apply blur, mask controls, precompose/enter/return and diagnostics contracts still pass |
| Export | M1 idle/busy/cancel/readback/unsupported-encoder/compatibility contracts remain unchanged and pass |
| Timeline zoom | Timeline buttons retained on phone; larger screens also retain transport controls |

This is focused preservation evidence, **not exhaustive acceptance of every advanced control**. The baseline `CONTROLS.md` inventory remains authoritative for the broader behavior/limitations. No functional creative subsystem was removed.

## Tests executed / verified results

Environment: isolated Linux medium worker; locked dependencies; Chromium 159 / Playwright Chromium v1255 using software SwiftShader.

| Check | M1 base | M2 head |
|---|---:|---:|
| Build / TypeScript (`npm run build`) | Pass | Pass |
| Unit (`npm run test:unit`) | 39/39 | 39/39 |
| Focused shell + preservation (`npx playwright test tests/e2e/shell.spec.ts tests/e2e/preservation.spec.ts --workers=1`) | 8 preservation contracts | 16/16: eight shell + eight preservation |
| Full browser (`npm run test:e2e -- --workers=1`) | 12/15, three failures | 20/23, same three failures; zero skips |
| Real capture checks | Four base captures | Four head captures |
| Whitespace (`git diff --check`) | — | Pass |

Eight shell tests cover the four viewport layouts/action access, phone focus containment/restoration/background isolation, resize state preservation, disabled/focus/reduced-motion states, and transform-key target geometry/function.

No lint script/config exists, so no lint pass is claimed. Hosted CI status is recorded below when available.

## Actual application screenshots

Four real matching Before/After comparisons are attached to this PR: **390×844, 768×1024, 1024×768 and 1366×768**, each captured at **2× device scale**. Same seeded mask/glow composition and selected first track on both sides; the fixture deliberately contains a small central shape. Its appearance is not a new rendering claim.

Captures use the repository's production-preview Playwright setup. The generic capture helper previously timed out on app startup; these are actual app screenshots, not mockups. Raw captures were inspected, polished once, recaptured, composed with handwritten annotations and visually checked. The final nonvisual change makes background timeline/popover controls inert while a phone drawer is open; it does not change the pictured closed-drawer state.

## Remaining issues / known limitations

All three unchanged render/export assertions still fail, with the same values as M1:

1. WebM metadata duration **0.000433 s**, expected **>0.1 s**.
2. Mask/glow-order pixel difference **0**, expected **>2**.
3. Spatial center red **193**, expected **>200**.

No assertions were lowered, skipped or marked expected-failure. The full browser check is intentionally red, not a green merge signal.

This milestone is a shell foundation, not the later mobile editor or full accessibility certification. Some dense legacy timeline/property controls remain smaller than recommended touch targets; horizontal toolbar/tab scrolling is intentional. Existing incomplete lock/snap and Trace semantics, nonportable media references and advanced rendering limitations remain. No Home/library, bottom-sheet editor, workspace presets, custom docking/resizing, timeline-model reconstruction or rendering optimization is included.

Untested: real Android 14 phone, Windows runtime, Vercel deployment, Safari/Firefox, physical GPU, screen-reader walkthrough, stylus/multitouch, sustained memory/performance, long-media synchronization and exhaustive advanced-feature parity.

## Performance measurements

Production JavaScript **1,656.10 kB minified / 484.70 kB gzip**, versus M1 **1,652.54 / 483.42 kB**. CSS **39.17 / 8.47 kB**, versus **29.31 / 6.52 kB**. Existing >500 kB chunk warning remains. These are build-artifact sizes, not FPS, memory, latency or GPU benchmarks.

## Git checkpoint / recommended next milestone

Baseline checkpoint: `checkpoint/phase4a-baseline` at `390c78d`. This milestone branches from M1 head `d784f3e`; the PR head identifies its review checkpoint.

Next: **Milestone 3 — Home/library management**, using the new shared visual primitives and the existing preservation contracts. Carry the three red engine assertions forward visibly; fix them in a separately bounded reliability/export change.

Merge only after requester review and explicit approval. No merge, deployment, paid service, scheduled task or autonomous watcher was created.
