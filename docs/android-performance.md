# Android performance phase 2

The first APK workflow passed all 175 editor unit tests, TypeScript/Vite
build, and the Rust WASM smoke test. It stopped because sdkmanager was not
on PATH. Explicit Android SDK setup is now part of the workflow.

Changes:
- Default Android preview to Half, retain user-selectable Draft and Full.
- Skip duplicate hidden full-resolution Canvas2D root rendering when the
  Android GPU compositor is available; nested composition Canvas2D path stays.
- Reuse canvas pool across renders with a 16 MiB mobile retained pool budget.
- Avoid resetting GPU backing size when CSS dimensions and DPR are unchanged.
  ResizeObserver requests updated frames when the preview dimensions change.
- Use display-paced playback with elapsed-time frame advances and a bounded
  catch-up interval; pause ordinary playback when the document is hidden.
- Ordinary constant-speed Android video layers can play continuously with
  drift correction. Nonlinear ramps, scrubbing and offline export seek.
- Release distant idle image/video elements and pause nonvisible video.
- Reduce intermediate preview and mask resolution in Draft/Half (subject to
  compositor minimum scale); never change requested export scale. Release
  unused mask chrome backing canvas.

New policy tests cover timebase, backing dimensions and retention. These
are implementation changes, not measured RAM or frame-rate benchmarks.
Native video codec integration, real phone/tablet tests and a successful
APK build remain pending. Browser/WebView autoplay and decoder capabilities
vary; verify video timing and audio sync on hardware before release.
