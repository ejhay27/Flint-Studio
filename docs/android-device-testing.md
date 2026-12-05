# Android phone/tablet validation

Last confirmed APK: run 47516574947, head 238e8efe, 188 passing unit tests,
Rust WASM ABI passed, debug app and instrumentation APKs compiled.
Download both from the Flint-Android-debug artifact (15931601000).
The newer binary transport and touch changes are not included in that APK.

## Manual device checklist
Install app-debug.apk on a test Android phone and tablet. Use a disposable
project and a short locally owned video/audio clip. Check:
1. Launch, new project, import local footage, close and reopen; media retained.
2. Portrait, landscape and split-screen: transport, inspector and timeline
   remain accessible; orientation must not change composition dimensions.
3. Tap controls once; drag and trim a selected clip, undo each once.
4. Pinch timeline and preview; add a second/third touch or interrupt a drag;
   no unintended edits or stale visual positions. Fit restores preview.
5. Play ordinary and ramped footage, pause, scrub, background and resume.
6. Export a short 720p MP4 with and without audio. Check playback, duration,
   color, A/V sync, save cancellation and cleanup. Try native source preview.
7. Repeat exports and preview changes while monitoring memory, thermal state
   and dropped frames; record exact device/WebView version and project size.

For codec smoke tests on an ADB-connected test device, install both APKs and
run: adb shell am instrument -w studio.flint.mobile.test/studio.flint.mobile.NativeCodecSmoke

## Latest touch changes
Timeline virtual viewport updates and pinch transforms coalesce at display
cadence. Timeline pinch scroll anchoring occurs after React layout. Interruptions
and lost capture cancel pending edits; unexpected third fingers cancel the
gesture. The preview uses the latest gesture transform rather than stale React
state. Added browser tests for viewport rotation and blur interruption.
The focused Flint Mobile Touch workflow runs the mobile test file independently
of the full suite and uploads reports. Browser touch emulation cannot validate
physical touch latency, vendor codecs, or mobile thermal/memory behavior.

## Automated Android alpha gate

The Android workflow now downloads its freshly built app and instrumentation
APKs into a separate API 35 x86_64 emulator job. The job installs both APKs,
uses 390 CSS-pixel phone and 800 CSS-pixel tablet targets, and requires an
explicit successful instrumentation result for each editor test and the native
AVC/AAC codec smoke. The editor test opens the actual local WebView app,
creates a distinct project, saves it, restarts the Activity, and reopens it.
On the phone it also checks persistence of a newly added text layer. It checks
horizontal overflow at the reopened editor. Logs and instrumentation results
are uploaded separately. No user's project is modified by the CI emulator.

This is a functional emulator gate, not a physical-device benchmark. Editor
controls are activated through WebView DOM evaluation; real touch gestures
remain covered by the browser touch suite and manual device testing. Actual
hardware encoder/decoder compatibility, storage picker interactions, sustained
performance, recovery after process death, release signing and Play Store
submission still need validation. The new gate must run successfully before
an alpha can be called verified. To avoid cancelling jobs mid-validation,
prefer holding further commits until the current checks complete.

## Video preview and offline export reliability

Both flat and spatial preview now use the same media initialization path,
including automatic preload and media readiness/error listeners. Offline
export uses separate source video elements so interactive playhead seeks
cannot supersede its frame requests. Export decoders and independent frame
snapshots are released at completion, failure and cancellation. Known
source duration is refreshed after loading and sampling avoids the exact
end-of-stream boundary. Decoder seek timeout closes the provider rather
than accepting a later event for a different request. Tests cover queue
rejection, redundant seek avoidance and pending seek events. HTMLVideoElement
sampling remains approximate; it is not a guarantee of exact decoded PTS.
Offline WebM and MP4 now reject failed required audio decoding/encoding
rather than silently exporting a silent video; existing explicit no-Opus
confirmation remains. Export failure messages are retained in the export
panel and logged. The export regression waits for real media imports and
reports a visible failure instead of only timing out waiting for a download.
All new changes require fresh CI. Real video cutout pixels, WebM export,
effect distinctness, and physical Android import reliability remain open.
