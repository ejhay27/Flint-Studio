# FX-M3 — Distinct library batch and inventory contracts

Stacked on FX-M2 `43ac229`. This bounded batch adds12 genuine operations:
Saturation, Exposure, Gamma, Color Tint, Vignette, Solarize, Luma Threshold,
Emboss, Edge Detect, Swirl, Bulge / Pinch and Checker Pattern.

`effectLibrary.ts` owns their declarations, scalar packing and GLSL. The existing
effect stack still owns enable/order/keys/masks/alpha/export and uses no new
backend or dependency. All17 previous IDs and shader mappings remain unchanged.
The existing per-entry source/parameter/all-pairs effect test now exercises29
entries with its original thresholds; no assertion was relaxed.

Radial coordinates are composition-centered, as in the existing distortion
passes; they are not a new object-bounds or aspect-correct lens model. Vignette
exposes an inner radius and feather. Swirl uses signed degrees; bulge accepts
signed amount. New color controls use the existing ordinary sparse color tracks.
RGB-only operations preserve alpha; distortion resamples alpha with transparent
out-of-range UVs. Edge/emboss use premultiplied neighbor energy to avoid hidden
RGB leaking into transparent edges. This is unsigned-byte linear rendering, not
HDR precision or physical-camera simulation.

Browser contracts exercise all12 effects on half-alpha content, stable allocated
target textures and disposal, representative sampling/color PNG-preview parity,
and actual add/key/edit/save/reopen/undo/redo at phone/tablet/laptop sizes.
Six target objects are retained; five allocate GPU textures in the unpinned
single-layer fixture, with no growth across repeated renders and zero after
disposal. This is a bounded software-renderer fixture, not a sustained benchmark.

The inherited57 transition and55 supported text-motion names are audited by
separate real-browser inventories. Shared aliases, inert defaults and unsupported
parameter responses must be reported explicitly, not counted as separate output
or removed from existing files/UI. Final classifications/counts accompany the
milestone report and Playwright attachments.

The audit reproduced a real text-origin bug: centered glyphs were painted into
an untranslated top-left spatial texture context, clipping the text. Spatial text
now translates to the texture center before drawing. The already-translated
Canvas2D caller is untouched. Inventory runs use the corrected actual app path,
with a separate baseline-failing centered-ink-bounds regression.

WebM duration remains the one inherited Phase4C failure, with assertions intact.
No200+ claim, automatic background removal, new camera model, DOF or shapes is
introduced. Physical Android/stylus, Windows runtime, Vercel, physical GPU,
non-Chromium, Canvas2D parity and sustained workloads remain unverified.
The inherited limit of16 enabled effects per stack remains; library size is not
simultaneous stack depth.

## Certified inventory

The locked production-browser inventories certify 29 effects, 52 transition
classes from 57 declarations, 47 text-motion classes from 55 declarations, and
the seven camera moves certified in FX-M2: 135 total, 65 short of 200.
Category-local deduplication removes exact aliases; categories are separate
operations (single-source effects, two-source transitions, glyph motion, camera).
This is not a mathematical proof over every possible parameter combination.

Transition aliases: radial-wipe/iris → circular-wipe; card-flip → cube-rotation;
speed-ramp/whip-pan → motion-blur. Intensity is inert for 34 names; duration
responds for all 57. Direction is inert for fade-black, fade-white and dip-color.
The inventory locks those limitations rather than claiming every knob works.

Text-motion aliases: zoom-out → zoom-in; mask-reveal → fade-in; shrink →
zoom-out-exit; mask-disappear → fade-out; floating → wave; wiggle → swing;
breathing → pulse. character-disappear is inert and excluded, not removed.
Tracking Reveal, Slide Out and Tracking Loop certify at the already-supported
character scope, not their inert default whole-text scope. All declarations
remain compatible. Tests attach every classification and pairwise measurement.

Explicit Checker Pattern/Bulge stack reversal proves noncommuting order;
disabling Checker Pattern returns the Bulge-only pixels. Existing effect
inventory thresholds and original render/export assertions remain unchanged.
