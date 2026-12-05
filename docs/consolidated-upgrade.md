# Flint consolidated editor upgrade

This branch combines the WebM timestamp repair, portable media package work,
four color grading effects, and H.264/AAC MP4 export into a single reviewable
integration based on the existing FX-M4 implementation. The original branches
and pull requests are preserved. No default branch changes.

Additional integration fixes:
- Recreate cached media elements when the source URL changes during hydration,
  relink, or undo. Release unused elements and disconnect stale audio graph nodes.
- Recover audio bytes directly from the persistent media store when possible.
- Revoke owned imported media URLs on editor teardown and clear decoded caches.
  This is not a complete memory-leak audit or asset database garbage collector.
- Import local SRT/basic WebVTT files via Import media. Each cue becomes an
  editable text layer with composition-frame timing, lower-third positioning
  and readable defaults. All cues import in one undoable document transaction.
  Cues outside the composition are omitted; overlapping cues remain independent.
  This is subtitle file import, not speech recognition or AI captions.

Verification: original individual PR unit/build jobs passed as observed before
integration. Consolidated CI must independently rerun; no claim of full browser,
physical-device, long-duration or 4K verification. Existing WebM and MP4 codec
limitations are documented. Flint is intentionally AI-free: no model inference, speech recognition, or cloud APIs.
The new retiming controls implement a multipoint linear or smooth cubic video speed curves and freeze frames,
with source continuity through trim/split and common preview/export timing.
The new Color Matte effect removes a selected background color with adjustable
chroma/luma tolerance, softness and despill. Neither tool is AI-based.
Separate audio remains unchanged by video retiming. Reverse playback,
reverse playback, graphical grading workspace/LUTs/scopes,
true temporal motion blur, depth of field and native Rust runtime remain open.
New tests require integrated CI and physical-device validation.

Review this integrated branch before replacing any existing development branch.

Speed curves use cubic Bézier segments in smooth mode, integrated analytically.
Legacy curves remain linear; new presets are smooth. Inserting a point and
rebasing after trim/split preserve the exact cubic shape until edited. The
inspector graph uses numeric point editing, not draggable tangent handles.
