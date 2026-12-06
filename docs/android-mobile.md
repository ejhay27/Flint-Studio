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
- Storage Access Framework supports local file selection and user-chosen
  output destinations. No broad storage permission required.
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
