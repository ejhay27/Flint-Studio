# Flint Studio release candidate gate

Status: **candidate preparation, not a stable release**. Version remains 0.1.0.
Scope: feat/flint-consolidated; the default branch is unchanged. Flint is AI-free.

## Verified baseline
Commit 8a9ec4ba317d4ed0b284a36c76befd68cc4e88b5 (December 6, 2026):
- Test Lab unit job 145896171493: 340 tests passed, 0 failed; TypeScript and production bundle built.
- Android run 47590704529: APK and emulator jobs passed. Phone and tablet editor launch/import/persistence, native AVC/AAC encoding/remux and source frame timing/color smoke checks passed.
- Mobile Touch run 47590704599: passed.
- Rust Core run 47590704518: WASM, Windows and Linux jobs passed.
- Full browser job 145896279881: in progress at audit time; not considered passed.
- Android combined artifact 15961988613: 1,937,806 bytes compressed (app and instrumentation APKs). This is not the standalone APK size or installed footprint.

These observations apply only to the baseline commit. Changes after that commit require their own CI.

## Feature audit (implemented areas, not a certification of every feature)
| Area | Included | Open risks / limits |
| --- | --- | --- |
| Timeline | linked moves, magnetic snap, ripple/roll/slip, nested comps, curve editing | linked operations are not universal; source duration limits |
| Vector and typography | node editing, pressure, modifiers, gradient/stroke/trim, text animation | SVG export does not reproduce every raster effect |
| Spatial and compositing | camera/lens, lighting, particles, channel mattes, displacement, GPU effects | artistic DOF/fog, bounded shadows, procedural particles, raw displacement sources |
| Media | persistent originals, asset bins/tags/favorites, relink, portable package | unused originals are not garbage-collected; no dedicated proxy generator |
| Audio | mixer/rack, beat analysis, spectrum visualizers | analysis limited to 120 seconds, no true-peak limiter, static rack parameters |
| Export | offline WebM/MP4, PNG, WAV, SVG; native Android codecs | hardware-dependent codec support, export memory limits, cancellation and device checks |
| Preview | auto quality, texture/geometry caches, pressure handling | software-rendered CI is not a real-device performance benchmark |

## Required release gates (all on one immutable commit)
1. Build with npm ci and the committed lockfile; TypeScript, unit suite and Rust checks green.
2. Full browser suite green, with exported WebM and MP4 files decoded by FFmpeg where codecs are available. Review skips and failures; do not infer MP4 availability from WebM.
3. Mobile-touch and Android phone/tablet emulator smoke tests green.
4. Install standalone debug APK on actual low-memory Android phone and tablet; import, edit, save, restart, relink and reopen portable package.
5. Exercise repeated 1080p30 and device-supported higher-resolution exports with video, audio, masks and effects; inspect timestamps, audio sync, alpha where supported and cancellation cleanup.
6. Stress-test playback, switching projects, background/resume, low-storage and memory pressure. Record actual peak RSS and frame times; investigate reproducible growth or crashes.
7. Review permissions, bundled dependencies/licenses, accessibility, distribution requirements, versioning and signing. Prepare a production-signed artifact only after approval.

## Distribution
The Android workflow now produces a separate installable debug APK artifact and JSON report containing the exact file size and SHA-256 tied to the build commit. The combined app/test bundle remains for emulator testing. Debug APKs are for internal testing, not a production release. No tag, store listing, or signing credential changes are made.
