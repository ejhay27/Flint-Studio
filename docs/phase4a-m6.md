# Phase 4A M6 — Timeline usability and architecture

Base: M5 `113fd69f06b5e11a21d5794ddeeeb255b1ac3347`.
Stacked on `feat/phase4a-m5-tablet-desktop`; nothing is merged or deployed.

## Ownership and preservation contract

- `timelineWorkspace.tsx`: memoized track/header/ruler boundary, vertical row virtualization with three-row overscan, horizontal clip culling, synchronized scroll geometry, pointer/keyboard inputs and native modifier-wheel zoom.
- `timelineEdits.ts`: pure immutable frame operations. No React/DOM runtime dependency.
- `mobileWorkspace.tsx`: retains the M4/M5 touch intent arbiter; extends it to both trim edges. Pan, pinch and cancellation are not document edits.
- `workspace.tsx`: still owns the document, history, rendering, catalogs, Inspector, import and export. Stable action proxies always dispatch to the current document; playback updates the timeline playhead imperatively.
- Existing group/ungroup, Boolean paths, pre-compositions, mask tracks, transition editing, key navigation, source thumbnails, audio peaks/beats/fades, lock/visibility/mute and contextual editing families stay reachable. New controls expose only actual implementations.
- New `markers` metadata is optional in v1 documents. Old documents still open. Marker metadata saves/reopens locally and in downloaded JSON; it does not bundle media.

## Editing semantics

Both trim handles support touch/mouse/pen and keyboard Left/Right (Shift = ten frames). Start trim keeps the exclusive end, advances audio/video source in-points and retains complete key curves. Video speed/rate and legacy inPoint/trimStart aliases are respected. Audio offsets remain **frames**, not seconds.

Moves commit once on release and translate selected unlocked clips with a shared composition-bounded delta. Absolute transform/audio/effect/mask/corner-pin keys, text animation starts and tracking/stabilization samples follow. Nested child timing stays local when moving the parent. During a grouped drag, the grabbed clip provides live feedback; other selected clips update at commit. Escape or pointer cancellation restores the uncommitted visual.

Split retains full interpolation curves on both halves, advances the right source offset, and is one undo step. Split refuses locked clips. Existing duplicate, grouping and nested-composition entry/exit paths are retained.

Ripple **delete** removes the union of selected unlocked intervals before surviving starts; overlapping survivors translate without being cut or resized. Locked survivors stay fixed. This is not a ripple-trim/insert engine. Delete and marker operations are undoable. Transitions referencing deleted clips are removed with the same history entry.

Markers: `M` or Timeline edit options / phone Browser → Tools adds at the current frame. Click/tap seeks; right-click or focused Delete/Backspace removes. Marker positions are composition-anchored, not automatically shifted by ripple. Reordering works through headers and named up/down controls; locked rows are barriers.

Snap is shared by mouse/touch: clip edges, playhead, composition start and markers; beat snapping retains its separate five-frame threshold. Ctrl/Command-wheel zoom is time-anchored. Touch pinch and background pan retain the existing gesture priority.

## Validation and measured boundary

New contracts cover source-aware head trim/split, shared moves/key timing, one-step history/cancellation, ripple/locks, markers/v1 reopening, named row controls/reorder, offscreen geometry/data, modifier-wheel and phone head trim. Seventeen pure-operation tests cover all temporal families, rate/offset units, immutable edits, union deletion and lock barriers. Existing phone, shell, tablet/desktop/preset and preservation contracts are rerun unchanged.

The bounded 100-hidden-track playback fixture measures track-tree render counts, not decoding, GPU throughput or sustained performance. Temporary M5 instrumentation counts each old inline track-tree evaluation. M6 counts each memoized boundary evaluation. Both use production builds, Chromium/SwiftShader and real playback after importing the same document; timecodes and counts are saved with the evidence. No benchmark claim extends to a physical device.

## Explicit limits and 4B/4C follow-up

- Not a complete editor-engine reliability milestone. Ripple trim/insert, arbitrary timeline item transfer across tracks, rich marker naming/dragging, undo coalescing for every legacy Inspector/graph edit, global lock enforcement and transition/reference reconciliation after every timing edit remain follow-up work.
- Existing grouping and nested compositions are preserved, not newly invented or claimed fully validated. **Nested-comp head trim/split can change local content origin**; legacy nested time remapping offsets only some temporal families. Do not rely on sample-identical nested trimming yet.
- Source-aware trim/split preserves audio/video offsets and complete key curves, but bounds-relative audio fades and procedural particle age may restart/recalculate at new clip bounds. Tail extension is composition-bounded, not constrained by all runtime source durations.
- Source thumbnails remain decoded-source samples; no frame-indexed filmstrip generation/cache is claimed. Very short clips can require zoom or numeric Inspector timing to reach separate edge handles.
- Virtualization bounds mounted rows and clip visuals, not scene-rendering work or the full document in memory. Playback still updates composition/Inspector state; only the static track subtree is isolated.
- The three known WebM-duration, mask/glow and spatial-render failures remain visible, with their original assertions intact. No GPU/export-quality fix is claimed.
- Physical Android 14/stylus, Windows laptop copy/runtime, live Vercel, physical GPU, non-Chromium, screen-reader hardware and sustained memory/audio-sync behavior remain untested.
- No merges, scheduled tasks, paid services or heavy dependencies.

## Phase 4A close-out

M1 repaired the test/CI foundation and export state contract. M2 established neutral tokens, accessible chrome and responsive shells. M3 replaced Home with real local project management, thumbnails, migration and missing-media recovery. M4 delivered the phone workspace and contextual sheets/touch intent. M5 delivered dedicated tablet/laptop arrangements, real dividers and persistent Essentials/Studio/Motion layouts. M6 extracts the measured timeline boundary and adds reversible timeline operations.

The six review branches are a controlled foundation, **not production-ready certification**. Phase 4B should close the timing/transition/global-lock/nested/fade/gesture reliability gaps and broaden media/history/accessibility regression. Phase 4C should resolve the three retained engine failures, portable-media/export reliability, sustained memory/decoding/audio synchronization, physical-device/GPU and cross-browser validation. Review/merge the stack in dependency order only after requester approval.
