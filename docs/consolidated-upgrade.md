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
limitations are documented. Automatic model-based segmentation, speech-to-text,
advanced speed curves, graphical grading workspace/LUTs/scopes and native Rust
runtime are not delivered by this branch. Do not present them as complete.

Review this integrated branch before replacing any existing development branch.
