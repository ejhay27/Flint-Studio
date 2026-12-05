# MP4 offline export

The new MP4 (H.264 / AAC) action uses the existing deterministic frame sampling,
offscreen compositor and WebCodecs encoder. It is stacked on PR #13 to inherit
the corrected export frame count, timestamps and error handling.

- AVC constrained-baseline with AVCC length-prefixed samples. Selects a level
  compatible with the requested even dimensions and frame rate; checks the
  actual browser encoder before starting. Reordered frames, configuration
  changes and dropped video frames fail rather than silently corrupting output.
- AAC-LC at 48 kHz, mono/stereo, encoded from the selected composition time range
  with a zero-based clock. Audio is not silently omitted if encoding fails;
  explicitly disable audio or use WebM. Uses decoder metadata, not guessed ASC.
- Fast-start ISO BMFF: ftyp, moov, mdat, sample size/offset/time/sync tables.
  Compressed samples are assembled as Blob parts rather than copied into a
  single additional full-size JS buffer.
- Existing WebM paths and other export actions remain available.

Limitations: browser/OS must expose working AVC/AAC encoders and decoder.
No alpha, B-frame reordering, edit-list compensation for AAC priming/padding,
nested audio expansion, streaming disk output, >4 GiB support or verified
hardware acceleration. The 32-bit version-0 track duration is bounded as well.
Audio mix preparation retains the existing whole-composition PCM allocation;
cancellation currently applies to the video phase, not initial mix preparation.
Not a native FFmpeg backend. Physical Android/Windows and long/4K export
performance remain unverified.

Unit tests check structural box offsets, timing and sample table content,
encoder capability selection and AAC trim timestamps. Browser playback test
runs when AVC encoding is available; unsupported environments skip explicitly.
The AAC mock/structural tests do not certify real AAC playback or A/V sync.
