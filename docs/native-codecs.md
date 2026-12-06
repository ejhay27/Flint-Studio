# Native codec adapter

The native Rust core now has a local FFmpeg process adapter for MP4/MOV/M4V
and WebM/MKV input, bounded raw RGBA decoding, raw 48 kHz stereo PCM audio
decoding, and MP4/H.264/AAC or WebM/VP9/Opus encoding. FFmpeg and ffprobe
must already be installed on the host; the executable does not download
or bundle them. Available codecs depend on the installed build. This uses
FFmpeg, not a codec reimplemented in Rust. No new Rust crate is needed.

Build with cargo build --manifest-path native/Cargo.toml --release --locked.
Examples (use flint-core.exe on Windows):

    flint-core decode-video 1280 720 30 0 300 input.mp4 frames.rgba
    flint-core decode-audio 0 10 input.mp4 audio.pcm
    flint-core encode-video 1280 720 30 mp4 frames.rgba output.mp4
    flint-core encode-video 1280 720 30 webm frames.rgba output.webm mix.wav

RGBA8 inputs and outputs are tightly packed, top-down, constant frame rate.
Video decode scales to the specified dimensions (no aspect-ratio preservation).
Decode audio produces signed 16-bit little-endian interleaved stereo samples.
Optional audio input is a local WAV file; it is padded or trimmed to the
video duration. MP4 uses fragmented output to allow sequential writes;
WebM is nonseekable output with limited duration/seek metadata. Codec
priming and container timing must be validated for professional sync.
Both encoded outputs are opaque SDR YUV420; transparency, HDR, exact
variable-frame-rate timing and hardware acceleration are not implemented.

The adapter uses fixed argument arrays and local input containers only,
validates raw frame lengths and dimensions, uses exclusive destination
creation, and deletes partial outputs on ordinary process failures.
No shell or network protocols. It streams to disk instead of collecting
the entire output in a Rust buffer. Raw frame intermediates may be large.
Process interruption, disk exhaustion, long-running cancellation and
untrusted-media sandboxing require additional app-level hardening.

Linux CI runs the real codec round-trip test with installed FFmpeg;
Windows builds compile the adapter but do not run codec tests unless
FLINT_CODEC_TEST=1 is explicitly set. The browser renderer and export
paths remain unchanged: a future desktop/mobile host must connect its
composition frames to these native commands or library APIs.

Before distributing an FFmpeg binary, review FFmpeg and encoder licensing,
applicable patents, and redistribution obligations for the exact build.
References: https://ffmpeg.org/ffmpeg.html and https://ffmpeg.org/ffmpeg-codecs.html.
