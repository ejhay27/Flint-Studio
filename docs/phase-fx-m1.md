# FX-M1: render and effect-stack foundation

Stacked on `feat/phase4b-m1-edit-transactions` (`a96d5e4`). The requester explicitly prioritized effects/motion/spatial work before the remaining Phase 4B slices.

## Changes

- Layer effects now use the compositor instead of being applied twice or disappearing at mask boundaries. Each enabled effect gets a sequential ping-pong pass, so a sampling operation reads its predecessor's output.
- Isolated passes clear the scene background, avoid sampling their own framebuffer, and explicitly convert hardware-premultiplied layer output into straight-alpha graph values.
- Linear targets convert once to sRGB for visible output and pixel readback. Adjustment interpolation preserves the destination alpha instead of compositing the same layer over itself.
- Flat image/video planes use unlit materials so scene lights cannot tint imported pixels. The full regression run caught and verified this with the unchanged asynchronous-thumbnail color contract.
- Glow samples premultiplied energy and grows alpha over a three-radius halo; source-mask-before and final-mask-after produce different, verifiable results. Existing original tests remain unchanged.
- Film Grain amount, Hue Shift amount, Turbulence amount and Mirror axis now reach their actual shader slots. Mirror supports both axes; Gaussian and box blur have distinct sample weights; hue amount is signed.
- Effect keys clamp outside their endpoint range, interpolate sparse numeric/color tracks independently, and do not extrapolate. Existing snapshot keys remain valid. Editing an animated effect writes the changed parameter at the playhead, while static editing remains static.

## Preservation

Existing effect add, enable, reorder, duplicate, reset, remove, copy/paste and preset controls remain. Existing IDs, v1 files and parameter names are unchanged. Transitions still run in the material shader; the material effect count is zero to prevent duplicate effect application. No dependencies added, no catalog padding.

The compositor retains six reusable render targets and bounded material caching. Plain scenes keep the direct path. A focused repeated-render test checks stable texture counts and disposal, not a sustained performance benchmark.

## Boundaries

The inherited maximum of sixteen enabled effects per stack remains. Canvas2D fallback does not have GPU effect parity; this milestone certifies Chromium/SwiftShader only. Existing transitions/text-motion declarations are not counted as pixel-verified library entries here.

Remaining work includes a real editable spatial-camera program, transition/motion certification and library growth toward 200+, manual refinement tools, offline on-device segmentation, and geometry/shadow extensions. The inherited WebM-duration failure remains a separate Phase 4C issue. Physical Android/stylus, Windows runtime, Vercel, physical GPUs and non-Chromium browsers remain untested.
