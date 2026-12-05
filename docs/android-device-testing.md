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
