# Phase 4A Milestone 1 — Trustworthy foundation and preservation contracts

The foundation changes are implemented; rendering acceptance is still red. This is a bounded review milestone, not a production-readiness claim.

Base: `arena/33320214-flint-studio` at `390c78d8dc77b137938e821b1d7c7838f8f5036c`; existing checkpoint: `checkpoint/phase4a-baseline`. No UI redesign, dependency changes, format migration or engine rewrite.

## Changes implemented / bugs resolved

- Repaired invalid Actions step boundaries; FFprobe inspection and always-uploaded artifacts are separate steps. Frame listing avoids a `head`/pipefail SIGPIPE and media collection excludes its own destination.
- Moved Playwright HTML output to `playwright-report`, outside test artifacts.
- Separated export-settings visibility, video-session busy state and frame-readback state. Opening settings no longer starts live export audio or disables video entry points. Readback cannot clear an active session or close settings.
- Guarded concurrent video starts; disabled settings/dismissal/competing outputs while busy. Cancel appears only while an offline cancellation handler exists. Both video paths restore playback/playhead and release busy state on return/error; compatibility recording waits for recorder stop and releases capture video tracks.
- Repaired browser fixture serialization: builders and timing cross the page-evaluation boundary explicitly. Corrected the nonexistent imported-clip selector and inclusive-range expectation. No render assertion was relaxed, skipped or marked expected-failure.
- Added eight focused UI contracts derived from the baseline inventory.

## Files modified

`.github/workflows/browser-tests.yml`, `playwright.config.ts`, `src/workspace.tsx`, `tests/e2e/export.spec.ts`, `tests/e2e/preservation.spec.ts`, `docs/phase4a-m1.md`.

## Features preserved / contract coverage

| Contract | Verified behavior | Not claimed |
|---|---|---|
| Add / undo / redo | Real Text action; clip count 1 → 0 → 1; saved text kind | Complete history transaction safety |
| Timeline / transform | Track selection, next frame, duration trim, transform key, split, undo; saved timing checked | Source-aware media split/trim or gesture parity |
| Version 1 round trip | Save and file-input reopen retain effects, masks, keys, nested layers, corner pin, audio-key and transition metadata | Portable media or valid cross-nested transition semantics |
| Advanced tool reachability | Apply Gaussian Blur, select mask controls, diagnostics shortcut, precompose/enter/return | Full effect, mask, Trace or nested render parity |
| Idle export | Both video routes enabled, no idle Cancel, retained settings, no playhead change | Audible output/device coverage |
| Offline session | Competing actions/settings/close disabled, cancellation reachable, nonzero playhead restored | Universal cancellation or successful long export |
| Unsupported encoder | Capability feedback returns to idle and retains settings | Every encoder/device failure |
| Compatibility route | Real one-frame WebM download completes and both routes return idle | Output dimensions, sync or codec correctness |

All existing creative subsystems and `.flint` v1 serialization remain in place. The audit inventory at baseline `390c78d` remains the broader preservation checklist; these tests are deliberately focused, not an assertion that every control is working.

## Tests executed / verified results

Environment: isolated Linux medium worker; locked `npm ci`; Chromium 159 / Playwright v1255, software SwiftShader. No physical-GPU improvement is claimed.

| Check | Base audit | Milestone |
|---|---|---|
| Build / TypeScript (`npm run build`) | Pass | Pass |
| Unit (`npm run test:unit`) | 39/39 | 39/39 |
| Focused UI (`npx playwright test tests/e2e/preservation.spec.ts --workers=1`) | New | 8/8 |
| Full browser (`npm run test:e2e`) | 2/7; 5 failures | 12/15; 3 failures, no skips |
| Workflow (`actionlint 1.7.7 -shellcheck=`) | GitHub rejected syntax | Pass; shellcheck not installed/run |
| Reporter folders | Nested-folder conflict | No conflict |
| FFprobe | No export reached | VP9 1280×720 + Opus; bad duration confirmed |

No lint script/config exists; lint is **not** reported as passed. GitHub-hosted CI is separate from these local results.

## Remaining issues / known limitations

The full browser suite intentionally remains failing:

1. **WebM duration:** fixture now reaches a real download; browser and FFprobe report **0.000433 s**, versus the unchanged browser assertion **>0.1 s** (13-frame inclusive range expects about 0.433 s). VP9 1280×720 and Opus tracks exist, but timing/sync acceptance is **not verified**. This is newly exposed, not a new passing export claim.
2. **Mask/glow order:** pixel difference **0**, unchanged assertion **>2**.
3. **Spatial scene:** center red **193**, unchanged assertion **>200**.

Cancellation and configured 1280×720 PNG tests now pass through the separated state/readback lifecycle. The old alpha check remains weak (`alpha >= 0`); it is not transparency acceptance.

Other audit findings remain: nonportable media references, incomplete lock/snap semantics, responsive overflow and advanced render-path limitations. No Android 14 phone, Windows runtime, Vercel deployment, Safari/Firefox, physical GPU, sustained memory/performance, long-media sync or comprehensive touch testing was possible.

## Performance measurements

Production JavaScript: **1,652.54 kB minified / 483.42 kB gzip**, versus baseline **1,651.83 / 483.18 kB**; CSS unchanged **29.31 / 6.52 kB**. Existing >500 kB bundle warning remains. These are artifact sizes, not FPS, memory or latency benchmarks.

## Actual application screenshots

The review PR carries a real baseline/head Export-settings comparison. These are captures of the app, not redesign mockups.

## Recommended next milestone

Milestone 2: design system and responsive workspace shell, preserving these contracts and the full inventory. Carry the three red rendering/export assertions forward visibly; address engine correctness in a separately bounded reliability/export change, not by lowering thresholds.

Merge only after requester review and explicit approval.

