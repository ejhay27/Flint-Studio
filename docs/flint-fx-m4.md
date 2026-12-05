# FX-M4 — Manual background removal

Stacked on the unmerged FX-M3b branch at `0c047f0`; no AI model or dependency.

Image/video Inspector → **Manual cutout** opens a dedicated pointer workspace.
Erase/Restore use round composition-pixel brushes, diameter and hardness;
Feather softens the alpha edge and signed Edge expands/contracts retained alpha.
Image/Mask views, fit/zoom and the Pan tool are view-only. Done returns to the
same Inspector. Inputs and buttons keep the established charcoal/focus tokens.

Each pointer release is one immutable history transaction. Escape, pointercancel,
lost capture and a second simultaneous pointer discard the current stroke.
Pointer drafts never enter the local-save queue. Undo/Redo, duplicate/copy/paste,
JSON Save/Open and existing mask booleans carry ordinary non-destructive mask
data; source media bytes/URLs are unchanged. New brush masks intersect preceding
enabled masks instead of exposing pixels outside a prior cutout.

Stored data is bounded: 512 strokes, 8192 points/stroke, 65536 total points,
finite coordinates ±65536, diameter1–8192, hardness0–1. Import rejects invalid
roots/strokes, removes invalid points and truncates excess data. The UI caps long
gestures through sample reduction and blocks at its remaining storage budget.
Reset/Hide all are undoable.

Limitations: strokes are static composition-space mattes, not tracked/animated
rotoscoping, per-source masks or automatic segmentation. Fine hair/translucent
edges depend on manual work. Proxy edges need not be bit-identical to full-size
export. Existing path-only transforms/key controls are not offered for brushes.
SVG still cannot represent raster masks; use transparent PNG/video instead.
The inherited legacy path proxy-coordinate issue is not repaired here.

The known WebM-duration failure remains unchanged; media portability, physical
Android/stylus/Windows/GPU, non-Chromium and deployment remain unverified.
Automatic offline removal is FX-M5 only after the requester's go.
