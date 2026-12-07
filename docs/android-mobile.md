# Flint Android: phone and tablet foundation

The same editor is packaged in an Android Activity with a secure local HTTPS
asset origin using AndroidX WebKit. The existing responsive phone/tablet
workspaces, touch gestures, local project library and TypeScript/WebGL renderer
are retained; the native build also includes the optional Rust WASM processing
module. There is no network permission in the manifest. Remote font downloads
are therefore unavailable; imported or bundled fonts remain usable.

## Build
Requirements: JDK 17, Gradle 8.9, Android SDK 35, Node 22, Rust for the optional
WASM artifact. Minimum Android API 26 (Android 8.0); a current Android System
WebView is recommended. From the repository root:

    npm ci
    rustup target add wasm32-unknown-unknown
    cargo build --manifest-path native/Cargo.toml --release --locked --lib --target wasm32-unknown-unknown
    node scripts/install-native-core.mjs
    npm run build
    gradle -p android :app:assembleDebug

The debug APK is android/app/build/outputs/apk/debug/app-debug.apk. CI builds
and uploads this artifact. No signing key, Play Store release or verified APK
is committed. The Gradle files use AGP 8.7.3 and AndroidX WebKit 1.12.1.

## Device behavior
- Portrait and landscape retain the editor across configuration changes.
- Android system insets protect controls from cutouts, bars and keyboard.
- Storage Access Framework opens the Android Files browser, prefers primary internal storage, and requests local-only providers. Android may honor or ignore the initial location depending on its document provider. Imported media is copied into Flint's app-private IndexedDB asset database; project edits do not modify the selected original. No broad storage permission is required.
- Voiceover: Project > Record voiceover requests microphone access only after tapping the record control. The app records in the foreground, converts the result to WAV and passes it through the normal editable audio import. Recordings are limited to 90 seconds per take in this alpha. Leaving the foreground or closing the recorder discards an active recording. Test permission denial, grant, backgrounding, restart, waveform and export on physical devices.
- No contacts, location, phone, all-files, background microphone or network permission is requested. Android app-private storage does not require a permission prompt.
- On Android 10+, the export dialog defaults to direct MediaStore output: MP4/WebM in Movies/Flint Studio, PNG in Pictures/Flint Studio, WAV in Music/Flint Studio. Uncheck the device-library option to choose a destination manually. Project files and SVG retain the system document picker, as do all exports on Android 8–9. Pending media items are published only after successful writes; incomplete items are discarded on handled failures or cancellation. This needs emulator and physical-device verification.
- Exports transfer in 128 KiB chunks, capped at 2 GiB per document.
  Transfer failures may leave a partial destination; the user is notified.
- Android WebView supplies WebGL and available WebCodecs support. MP4,
  WebM and audio codec availability depend on the device and WebView.
  The existing compatibility paths and error handling remain.
- Native FFmpeg CLI is NOT bundled or invoked on Android. No JNI codecs,
  native GPU engine, background rendering service or iOS package yet.

## Required verification
Verify APK compilation, install and launch on Android phone and tablet,
portrait/landscape, project creation and restart persistence, local file
selection, touch timeline trim/pinch, color/mask controls, PNG and video
exports, cancellation and save failure, and sustained memory behavior.
Run phone/tablet browser tests plus native bridge unit tests; real device
testing remains necessary.
