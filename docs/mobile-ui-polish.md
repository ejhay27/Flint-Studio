# Flint mobile UI polish

The visual direction is a compact graphite editing environment with a warm
neutral accent, not a branded dashboard. The project library uses real
composition thumbnails, a two-column phone grid (single column below 350px),
and readable project metadata. New projects support portrait, landscape and
square presets, with custom dimensions and frame rate still editable.

Editor changes: clearer save-state indicator, larger touch controls, more
legible inspector hierarchy, rounded bottom sheets, consistent timeline clip
styling, preview zoom and quality status, real import button and import
feedback, dismissible longer-lived error notifications. Export groups the
existing actions into video, frame/audio and project files; native MP4 remains
explicitly experimental. Existing edit history, renderer, export settings and
file formats remain unchanged by this UI pass. No logo on the home screen,
decorative gradients, new font download, or additional UI dependency.

Regression coverage adds portrait preset and export dialog navigation. The
new styling and UI flow have not been verified in a built APK or visually
reviewed on physical devices. The media-import crash hotfix remains a release
blocker pending device verification. The latest CI run must validate both
changes before alpha distribution.

## Editing workflow refinement

Timeline ruler intervals adapt to zoom and visible range; layer icons and
subtle clip colors distinguish media types. The phone toolbar exposes direct
import and keyframe shortcuts. The transform value graph samples the existing
easing function, displays labeled axes and playhead, and has larger touch hit
targets. Key moves are constrained to the clip and adjacent keyframes. The
transform speed graph estimates absolute velocity in units/second and is
read-only; video retiming remains editable in the separate speed curve editor.
Previous/next/add/remove key controls are explicit. Unit and browser tests
cover ruler spacing, bounded key moves, shortcut and graph modes. Visual
review, actual touch tests and latest APK build are pending CI/device checks.

## Effect discovery and inspector navigation

The effect library now searches names, categories, descriptions and parameter
labels together, offers All/Recent/Favorites collections, and filters by the
selected layer's supported effect kinds. Locked, absent or incompatible layer
targets cannot apply effects. Recent ordering follows actual recent use.
Favorites remain local and the selected layer's effect stack has a direct link.
Inspector properties are divided into collapsible sections, including separate
timing, effect stack, keyframes and graph editor sections. Advanced sections
start collapsed on phones; tablet/desktop preserve expanded controls. A section
index jumps to and expands the desired properties, with collapse/expand-all
controls. Existing property controls remain mounted when hidden so local drafts
survive section navigation. These changes are chrome/workflow changes, not new
rendering features. Unit and mobile regression tests were added, but compilation,
visual review and physical-device validation remain pending.

## Media, layers and transitions

The Project browser filters actual composition layers by media type, name,
and source filename. All-layer mode also exposes text, shapes and other
layer types. Selection, rename, visibility, lock and single-layer reordering
use existing history commits; locked layers cannot be renamed or moved.
No new asset storage or extra thumbnail decoding was added. The transition
browser searches names, categories and descriptions, prefers an overlapping
visual clip pair involving the selected clip near the playhead, and reports
available overlap before applying. Reversed and nonoverlapping boundaries
are rejected; requested durations above the overlap are clamped. Existing
transition presets and controls are retained. New helper and phone workflow
tests are committed, not yet verified. Latest APK and physical device testing
remain blockers, including the reported import crash.

## Typography and canvas mask editing

Typography controls now have labeled text entry, typeface, style/alignment,
appearance and spacing groups. Browse opens the font browser rather than
only changing its tab. Text background can be cleared to transparent.
The size control is bounded to 1–2048 pixels. Existing advanced text
geometry, extrusion and animation controls remain available.

Mask selection no longer implicitly enters point editing. The explicit
Edit points on canvas action enables overlays, pauses playback and closes
the phone inspector. Done returns to the mask section. Preview zoom is
preserved when entering and leaving point editing. Hit radius is 22 CSS
pixels for touch (10 for mouse), accounting for mask and preview scale;
visible controls also scale consistently. The initial finger offset is
retained during dragging. Locked or disabled masks cannot be dragged;
locked layers cannot add, remove or edit masks. An existing animated path
editing bug is fixed by writing edited points directly into the current
key rather than rebaking previous interpolation. Canvas gestures coalesce
preview state updates per display frame and cancel on background/blur.
New unit and mobile regression tests are committed, not yet run in CI.
The latest APK, import crash reproduction and actual device performance
remain unverified.

## Audio editing and verified build

The audio inspector shows the trimmed source waveform from existing analyzed
peaks, with a clip-local playhead scrubber, fade overlays, automation key
markers, effective gain in dB and pan readouts. Volume/pan controls, bounded
fade lengths, symmetric fade presets and previous/next/remove/clear key
actions use the existing audio engine and project history. No extra decode
is triggered by displaying the waveform. On Android alpha, explicit beat
and waveform analysis is single-flight and limited to known source durations
of 120 seconds or less; longer audio is not newly prohibited from import.
The limit reduces, but cannot eliminate, decoding memory risk. Analysis
results are not applied to a changed source or newly locked layer.

Verified Android build run 47522874305, head c41984dd, passed 206 unit tests
and built app/test APKs (artifact 15934616029, 1,842,775 bytes zipped).
Mobile touch run 47522874208 passed 20 of 21; the sole failure expected 200%
instead of the actual 200% · Full zoom/quality label. Updated the assertion
to require both parts. That correction and new audio tests are not yet
verified. Emulator test was queued; physical device import crash remains
unconfirmed. Latest audio changes are not included in the linked APK.

## Auto Beat

Auto Beat has Bass only, Non-bass impacts and Bass + impacts modes. The
new deterministic detector uses independently filtered energy envelopes,
roughly 30–160 Hz for bass and twice high-passed around 220 Hz for impacts.
Adaptive onset thresholds, band-energy ratios, sensitivity and minimum gap
reject sustained sound and reduce cross-band false positives. Combined mode
merges nearby hits, not a synthesized BPM grid. Estimated bass tempo is
reported only for sufficiently regular intervals. Markers are saved in source
time with type and analysis settings, and existing beat snapping/reactive
controls use the selected result. Trimmed-out markers are excluded. All audio
processing is local; no AI. Android explicit analysis retains the 120-second
source-duration safeguard. Filters are approximate, not isolated instrument
stems or guaranteed detection of every musical hit. Synthetic regression tests
were added; latest build and real music validation remain pending.

## Regression triage after Auto Beat

At head 9358b783, CI passed 212/212 unit tests (including the synthetic
Auto Beat tests), Rust native Linux/Windows checks and WASM. The Android
build failed resolving Kotlin stdlib-jdk8 1.9.20, after unit and WASM tests
passed; emulator was skipped. The mobile suite passed 20/21; full browser
suite passed 113/148. A large group of failures were duplicate Properties
accessible labels or changed graph/browser integration selectors. Manual
cutout was hidden in the collapsed mask section and the audio inspector's
labels had changed. This pass disambiguates browser actions, restores
scroll-region and graph/transition integration classes, exposes manual
cutout directly, preserves audio labels and updates the tests for explicit
mask editing and scroll-to-volume. No assertion thresholds for rendering
or export were relaxed. The Android workflow retries remote dependency
resolution once and captures logs; the focused suite now also exercises
tablet arrangements, editing transactions, camera and effect controls.
Actual rendering/export failures (effect distinctness, video cutout pixels,
and offline WebM download timeout) remain open. These fixes require fresh
CI. No physical Android test has confirmed the original import crash.
