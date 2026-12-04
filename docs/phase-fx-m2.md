# FX-M2 — Spatial camera and editable movement

Stacked on FX-M1 `3d4e284`. Camera evaluation is extracted into `cameraMotion.ts`, with no renderer dependency on a preset name.

- Optical zoom changes the projection lens, not camera distance; dolly and zoom now have different depth/parallax.
- Camera pose evaluates independent sparse tracks with held endpoints and finite lens bounds. Nested parent transforms compose as matrices, including rotation and scale; cycles/missing parents terminate safely.
- Camera properties show evaluated values. Editing an animated camera writes a full ordinary key at the playhead; static edits remain static. Transform diamonds, reset and Add keyframe use evaluated snapshots.
- Orbit, dolly, truck, pedestal, pan, tilt and roll produce ordinary editable transform keys. Apply is one undo step, replaces only the inclusive chosen range, preserves outside keys and respects locks/clip bounds. Signed amount reverses a move. Duration is capped at600 intervals.
- Moves use initial camera-local axes within parent space. Orbit rotates position and view about the parent-space composition origin, retaining any initial aim offset. It keeps the origin targeted when initially aimed there. Keys are sampled each integer frame; Graph editor remains available, including both tilt/yaw rotation channels.
- Camera controls use existing Inspector/bottom-sheet paths and visual tokens. Phone Home-owned open/save feedback sits above the contextual toolbar, including safe-area inset.

## Compatibility and boundaries

Existing v1 files/keyframes remain readable and presets persist only as ordinary keys. Legacy camera z0 retains auto-distance; generated exact plane crossings use epsilon. Signed nonzero Z is legal. Correcting zoom from dolly to lens changes perspective of old zoomed depth scenes intentionally.

No DOF, arbitrary target/constraint rig, camera gizmo, render backend or heavy dependency is added. Canvas2D fallback does not provide spatial camera parity. This is functional Chromium/SwiftShader verification, not a physical-device/GPU or sustained performance claim.

The seven move generators are counted only after source/time/parameter/pairwise rendered comparisons. The FX-M1 count remains17 effects; no transition/text-motion declarations are added to the verified total. WebM duration remains the known Phase4C failure with its original assertion unchanged.
