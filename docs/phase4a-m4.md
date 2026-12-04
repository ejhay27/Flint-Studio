# Phase 4A Milestone 4 — phone editing workspace

Base: `feat/phase4a-m3-home` at `c03c8a7`. No format, renderer, shader,
export algorithm or dependency change. Keep this stacked until the earlier
milestones merge. Physical Android 14, Windows and Vercel are not validated.

## Phone operating order and ownership

Below 700px: back/name/history/export/overflow → local-save/media status →
composition preview → single frame-step/play transport → compact multitrack
timeline → contextual tools. Tablet and laptop keep their M2/M3 arrangements.

`mobile.css` extends the existing charcoal, typography and Lucide system. Main
phone chrome is 44px; the bottom row is 52px. Track headers are 72px rather than
132px. Media colors belong to the real renderer, not the shell.

`mobileWorkspace.tsx` owns view-only preview pinch (1–4×), constrained pan,
phone timeline gesture intent, decoded-source thumbnail canvases and a single
touch-release activation path. Native compatibility clicks are de-duplicated;
mouse/keyboard activation and native fields are not replaced. Transition badges
keep a separate tap/resize intent. No document-level gesture listeners survive.

## Preservation map

| Existing family | Phone path |
|---|---|
| Back, title, undo/redo, export | Top bar |
| Open, Save, diagnostics | Overflow (File actions) |
| Composition, media, fonts, assets, effects and transitions | Media → original Browser tabs |
| Every existing Add kind and all shape types | Timeline + → unchanged Add popover |
| General audio/text/effects/transitions | Unselected bottom row; Media remains available when selected |
| Transform, timing, shape, text, audio, particles, cameras, parenting, nesting, masks/mattes/pins, effects and graph | Edit → original conditional Inspector, scrollable and expandable |
| Selected text / shape / audio quick controls | Context row jumps directly to Typography / Vector shape / Audio; audio offers Fades, not unsupported audio effects |
| Visibility, lock metadata, audio mute/solo | Original Inspector, rather than tiny permanent track buttons |
| Group/ungroup, key/clip navigation, start/end, beat display/snap | Overflow → Timeline tools (also Browser → Tools) |
| Multi-select and layer order | Edit sheet actions; grouping and Boolean paths retain original handlers |
| Camera guides, active camera, quality, camera selection, mask editing, Trace | Preview controls; original Trace remains a full-screen phone panel |
| Mask strip and mask path keys | Original timeline mask strip |
| PNG, SVG, JSON, WAV and both video export paths | Original Export dialog, phone-sized fields |

All Inspector/catalog contents remain mounted by their existing kind conditions,
not recreated as a reduced phone-only subset. Footer actions moved to Tools;
the inert legacy SNAP checkbox is not duplicated. Clip-edge snapping is real and
phone-only; beat snapping keeps the existing helper.

## Gesture contracts

- Tap a clip/header to select. A selected, unlocked clip drags horizontally;
  its right-edge handle changes duration. Vertical intent pans tracks.
- Empty/unselected timeline drags scroll; taps seek. Two fingers cancel a pending
  edit and zoom around their midpoint. Scrolling and cancellation create no edit.
- Move/tail-trim/transition-resize commit once on release, so one Undo reverses one
  gesture. Preview zoom/pan/quality do not modify the document or export settings.
- Hold a clip for properties. Enable Multi-select before tapping more headers;
  use Layer up/down for touch reordering. Tool rows swipe horizontally.
- Preview gestures yield to mask point editing and camera-guide overlays. Disable
  guides to pan/zoom where a camera guide would otherwise own the touch.
- Browser/Inspector are exclusive bottom sheets with close/Escape/scrim dismissal,
  focus containment/restoration and inert background controls. Expand/Collapse
  changes sheet height; this is not free-form docking or divider dragging.

## Deliberate limits

The existing tail-only trim, temporal/media-offset/keyframe/transition retiming
limits, shallow duplication and wider lock-enforcement gaps remain. Lock blocks
the new touch clip drag only; it is not a global editing lock. Thumbnails sample
already-decoded image/video pixels once when ready, never seek shared media;
they are not a full filmstrip or a thumbnail-generation worker.

There is no timeline virtualization, ripple editing, marker system, nested-engine
rewrite, adaptive-quality algorithm, new speed control or device-performance
claim. Existing Full/Half/Draft names and actual buffer scales are retained.
Phone software keyboard, screen reader, iOS/Safari and real sustained multitouch
are untested. The three known engine assertions stay unchanged and failing.
