# Flint native core, milestone 1

Dependency-free Rust library and command-line executable. The first migrated
operation is linear-light alpha-aware temporal accumulation for shutter blur.
The Rust implementation uses bounded allocation, validates RGBA dimensions and
sample lengths, supports up to eight samples, and matches the TypeScript
quantized sRGB conversion. This is a pixel-processing foundation, not a native
video decoder, encoder, GPU renderer, or application shell.

## Build and test

From the repository root, with Rust/Cargo installed:

```sh
cargo test --manifest-path native/Cargo.toml --locked
cargo build --manifest-path native/Cargo.toml --release --locked
```

Native CLI, using raw tightly packed RGBA8 frames, all the same dimensions:

```sh
native/target/release/flint-core shutter 1920 1080 output.rgba frame-a.rgba frame-b.rgba
```

Use flint-core.exe on Windows. Output must not exist. This command does not
decode MP4 or generate encoded video.

## Optional browser integration

```sh
rustup target add wasm32-unknown-unknown
cargo build --manifest-path native/Cargo.toml --release --locked --lib --target wasm32-unknown-unknown
node native/tests/wasm-smoke.mjs native/target/wasm32-unknown-unknown/release/flint_core.wasm
node scripts/install-native-core.mjs
npm run build
```

When the local compiled module is available, offline shutter rendering uses
it for pixel accumulation. Otherwise the existing TypeScript backend remains
available. The browser still handles rendering, decoding, and encoding. WASM
is not a native Windows or Android app, and copying RGBA into WASM may cost
additional memory/time. No speedup is claimed.

The new CI workflow builds and tests Rust on Windows and Linux, builds the
WASM module, runs an ABI smoke test, and uploads artifacts. Compilation and
tests require verification. Android NDK integration, app shells, native
codecs, GPU interoperability and full profiling remain future milestones.
