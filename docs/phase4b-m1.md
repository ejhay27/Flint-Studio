# Phase 4B M1 — Edit transactions and history boundaries

Base: Phase 4A M6 `582e8535`; stacked PR, not a merge or deployment.

## Reliability contract

- One reducer owns present/past/future. Successful immutable document edits atomically append one prior snapshot (maximum40); undo/redo restore exact snapshots. Deep structural no-ops and blocked edits preserve redo and do not consume history. Selection, playback and panel state are not document history.
- Currently locked layers cannot be removed, modified or crossed by surviving peer rows through any commit. Visibility, mute, solo and unlocking remain legal; unlock must be a separate edit before changing content. Invalid mixed structural transactions are rejected as a whole. Existing per-selection move/delete still operate on unlocked members. Group, ungroup, boolean paths, pre-comp and locked-comp entry give explicit feedback. Missing-media relink on a locked layer asks for unlocking.
- Workspace preset visibility is applied before paint, preventing the following keyboard toggle from racing stale panel state. Shell layout defaults run in the same layout-effect phase, before preset overrides, including phone/tablet transitions.
- Graph points, mask points/handles and camera-guide position use pointer-captured draft previews. Camera click-to-position is preserved. Release commits once; Escape, pointercancel or lost capture discards the draft and keeps redo. Drafts do not enter local autosave. Ctrl/Cmd+Z, Shift+Z and Ctrl/Cmd+Y work outside editable fields; during these gestures they cancel the draft first.
- Nested composition entry starts local history. Exit restores the parent history and commits the child session once only if content changed. No-edit navigation preserves the parent's redo. File Save serializes the root composition even inside a child; existing root local-autosave reconstruction remains. Locked compositions cannot be entered for editing. Runtime audio hydration updates present/past/future and saved parent scopes without user history entries.

## Preservation and verification

No layout, creative control families, timeline edit/source-frame semantics, render backends, export engines or v1 format were replaced. Existing media flags, markers, phone/touch intent, tablet/desktop arrangements and presets remain. No dependency added.

Five new browser contracts reproduced actual failures on M6 (redo loss, locked graph modification, graph undo granularity, locked grouping, cross-composition undo). Integrated affected contracts:48/48, including12 reliability cases and the unchanged timeline/phone/arrangement suites. Pure reducer:24 new node:test cases. Full results and real four-viewport Before/After proof are in the PR's §21 report; the three known Phase4C engine assertions remain unchanged and red.

## Scope limits and next milestones

This is not a universal transaction framework for every legacy numeric field, asynchronous workflow or viewport transform. Numeric inputs still commit per change, rather than on blur. Existing graph coordinate/value math is retained; this does not certify graph retiming collisions or richer keyboard graph accessibility. Lock means protection of layer document content, not frozen pixels against composition settings, parent transforms or referenced media/effects. Transition/reference lifecycle reconciliation remains separate.

Suggested Phase4B order:
1. M1: atomic history, lock policy, cancellable property gestures and composition history boundaries (this PR).
2. M2: ripple trim/insert and structural edit/reference reconciliation; define overlap and lock barriers before extending deletion semantics.
3. M3: nested composition/source-time compatibility, bounds-relative fades/procedural age and saved-document fixture regressions.
4. M4: media lifecycle/recovery/portable-document contract, asynchronous import/relink history and resource cleanup.
5. M5: gesture/accessibility hardening, richer markers and sustained editing regression matrix; physical-device validation when available.

Rendering/export failures remain Phase4C, not silently skipped. Physical Android14/stylus, Windows laptop copy/runtime, live Vercel, physical GPU, non-Chromium and screen-reader hardware remain untested. No production-readiness or performance improvement claim.
