# Color grading controls

Adds four independent keyframeable effects to the existing Color category, preserving
shader IDs 1–61 and the existing sequential, shared preview/export compositor.

- Levels: input black/white, gamma and output white. Crossed input levels are
  safely bounded in the shader.
- RGB Curve: piecewise-linear curve with fixed input knots at 0, .25, .5, .75, 1.
  Endpoints are fixed; the three internal outputs can be set independently.
  Channel selector 0=RGB, 1=R, 2=G, 3=B. Stack multiple instances for separate channels.
- Tonal Range: signed shadow, midtone and highlight adjustments with a midtone pivot.
- Tonal RGB Balance: independent signed RGB offsets applied to shadows, mids or highs.
  Stack three instances for independent three-way balance.

The existing effect inspector supplies numerical controls, keyframes, enable/order,
undo/redo and document serialization. The discrete channel and range selectors are
rounded to their legal integer values at render time. Invalid imported numeric values
are bounded or replaced with defaults. The defaults intentionally show a visible
grade, like the other library effects. Neutral settings restore source colors.

These are linear-RGB operations using the existing unsigned-byte render targets.
The effect inspector now includes a draggable fixed-knot RGB curve and a tonal color balance wheel. A 3D LUT effect imports local .cube files (2–33 grid points, SDR, 8-bit atlas), embeds their text in project data, and applies them in the shared GPU compositor. Strength is keyframeable. A preview-only scope panel computes RGB histogram, luma waveform and vectorscope from 128×72 preview samples at 4 Hz only when open, pausing during exports. These are not calibrated HDR/broadcast scopes, arbitrary-knot spline curves or a separate grading workspace.
Alpha is unchanged by the four shaders.

Tests cover IDs, parameter packing, animation, malformed values, the production
WebGL compositor, all controls, neutral values and unchanged alpha. The existing
full effect inventory is retained without relaxing its distinctness thresholds.
CI and physical-device performance remain unverified until the runs complete.
