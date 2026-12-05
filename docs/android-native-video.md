# Android native media engine (experimental)

The Android native MP4 action uses the existing deterministic offline compositor.
It can encode opaque AVC and AAC-LC through MediaCodec without WebCodecs
encoders. RGBA8 frames and 48 kHz stereo PCM negotiate binary ArrayBuffer chunks up to 512 KiB on supported Android System WebViews, otherwise Base64 chunks up to 128 KiB. This eliminates Base64 expansion on the binary path, not all copies.
Audio mixing uses at most ten seconds of output per window, retaining the
original clip automation grid. Separate compressed tracks are remuxed through
MediaExtractor and MediaMuxer into MP4 using a shared duration. The app saves
to a user-chosen document and cleans temporary files on ordinary exit.
Device-dependent codec priming and final sample duration require verification.

Limits: even dimensions, at most 1920x1080 pixels (portrait supported),
up to 60 fps, ten minutes, 2 GiB output. A/V source buffers and temporary
encoded files still require memory and disk space. The native encoder prefers
hardware on API 29+ when a suitable flexible-YUV codec exists.

## Native source preview

Select a video clip, position the playhead, and use **Decode native source
frame** in the retime inspector. The local original is transferred to a
temporary app-private file (maximum 128 MiB). MediaExtractor seeks to the
previous sync frame and MediaCodec returns the first presentation frame at
or after the retimed source timestamp. The decoder reports its actual
timestamp and codec name, converts cropped YUV planes to SDR RGB, retains
rotation metadata, and scales the preview to a longest side of 640 px.
The decoder supports source dimensions up to 4K pixel count, rejects HDR
and encrypted input, and has bounded time and packet counts. This is a
diagnostic native preview, not a replacement for precise timeline playback
or offline source sampling. No native audio source decoder yet. No GPU
surface/zero-copy transfer. No measured performance gains.

## Verification

The new dependency-free instrumentation runner exercises AVC encoding,
AAC encoding, A/V remux, native source decode at two timestamps and RGB
color/duration checks. Build the application and test APK:

    gradle -p android :app:assembleDebug :app:assembleDebugAndroidTest

With a test phone/tablet or emulator connected via adb, install the two
debug APKs and run:

    adb shell am instrument -w studio.flint.mobile.test/studio.flint.mobile.NativeCodecSmoke

The test prints PASS or FAIL. Actual hardware codec behavior, precise A/V
sync, memory usage and installation remain unverified. CI now compiles
both APKs and uploads them together. Browser/unit tests check bridge
protocols independently; those mocks do not prove Android codec support.

## Verified debug build

Run 47516574947 (head 238e8efe4dd7c0f8e849741b5adffda892e02634) passed 188 unit tests, the Rust WASM ABI test, the web build, and app/test APK compilation. Artifact Flint-Android-debug (15931601000) is 1,820,945 bytes compressed; it contains both APKs. The new binary bridge is subsequent to that build and requires fresh compilation and device verification. At 1920×1080 RGBA8, the upload uses 16 acknowledged binary chunks rather than 64 Base64 chunks, excluding control messages. No measured throughput or RAM improvement is claimed.
