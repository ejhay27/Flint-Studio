# Android native AVC export (experimental)

A separate Android native MP4 (video only) action uses the same deterministic
offline compositor and source-frame snapshot path as browser export. It does not
require WebCodecs VideoEncoder. Bottom-up RGBA8 frames are transferred one at
a time in 128 KiB chunks over a local-origin bridge. Native Java converts RGBA
to limited-range BT.709 YUV420 using codec-provided plane strides, selects a
compatible MediaCodec AVC encoder (preferring hardware on API 29+), and writes
encoded packets incrementally through MediaMuxer. Once encoding completes the
user chooses the output through Android's document picker. The temporary MP4
is removed on completion or ordinary failure/cancellation.

Limits: even dimensions, at most 1920x1080 pixels (portrait also supported),
up to 60 fps, ten minutes, 2 GiB output, opaque video only. The native action
rejects projects with requested audio and audio layers rather than silently
dropping sound; use the existing browser MP4 path or explicitly disable audio.
Native AAC, native source video decoding, direct GPU surface encoding and
zero-copy transfer are not implemented. Raw RGBA conversion and base64
transport can be expensive. Hardware acceleration depends on device codec
support; software fallback is possible. No speedup is claimed.

Unit tests cover bridge ordering, chunk integrity, cancellation and begin
failure. Java compilation and actual MediaCodec YUV layouts, frame ordering,
color, MP4 duration, cleanup and real-device performance require verification.
The previous Android workflow passed 179 editor unit tests, web build and
WASM ABI test but setup-android requested obsolete SDK tools; the packages
input now specifies only platform-tools, platform 35 and build-tools 35.
