# Cinematic rendering

- Offline WebM and MP4 export support optional temporal motion blur, 0–360 degree
  shutter and 2–8 samples. Each sample uses the actual compositor, fractional
  composition time, and source-video seek/snapshot. Output frame timestamps and
  audio mix timing are unchanged. Accumulation is bounded to one Uint16 RGBA
  buffer (8 bytes/pixel), with quantized linear-light premultiplied accumulation.
  One sample bypasses accumulation when disabled. Samples are clamped at range
  edges. Real-time compatibility recording rejects enabled shutter blur rather
  than silently omitting it. Preview and single-frame PNG do not use shutter blur.
- Active perspective cameras have static focus distance, focus range and
  defocus radius (0–32 px at 1080p). The layered GPU compositor reads actual
  per-pass depth textures and uses a bounded alpha-aware 16-tap approximation.
  Depth attachments are allocated only while enabled. This is not physically
  exact cross-layer occlusion, ray tracing or an optical bokeh simulator.
  Masks, corner pins and transformed effects can differ from true physical lens
  ordering. Focus settings persist in ordinary camera layer data.
- Readback requests are tied to the requested playhead and an explicit render
  epoch; repeated clamped shutter timestamps must still trigger a render.
  Reject unavailable source videos or incorrectly sized export frames.

Tests: shutter timing, linear-light/alpha accumulation, cancellation, focus
bounds and GPU depth defocus. Browser and real-device results must be checked
before merging. Large resolutions with many samples cost substantially more
time and memory. No AI, cloud service or new dependencies.
