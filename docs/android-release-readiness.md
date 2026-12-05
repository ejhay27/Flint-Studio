# Android release readiness

## Recovery
IndexedDB remains the canonical local project library. Meaningful unsaved
edits also schedule a best-effort localStorage checkpoint after 200 ms.
Backgrounding, pagehide and the native lifecycle checkpoint event trigger
a synchronous journal attempt followed by the serialized IndexedDB save.
The single checkpoint is limited to 524,288 UTF-16 code units, strips
thumbnails and transient blob URLs, and retains persistent media IDs.
A matching successful save clears its token, not a newer checkpoint.
On launch a distinct checkpoint at least as recent as the saved document
can be recovered as a separate project copy. No automatic overwrite.
The checkpoint is not a backup of source media, cannot guarantee recovery
after abrupt termination or quota exhaustion, and may be older than the
last edit. Larger documents use the normal IndexedDB path.

## Lifecycle and memory
Android sends memory pressure events and checkpoint requests. Outside
active GPU readback/video export, the editor releases retained text/mask
textures, text geometry, decoded audio and pooled canvases; critical
pressure pauses playback and selects Draft preview. GPU context loss
stops playback, requests cancellation and rejects pending readback.
Recovery invalidates preview resources and requests redraw.
The Android host safely detaches a crashed WebView and prompts reopening.
On launch it deletes only its own named temporary codec intermediates
older than 24 hours. It never deletes user-selected output documents.

## Verification
Journal unit tests cover malformed records, size limits, inaccessible
storage, transient URL stripping and token-safe deletion. Native lifecycle,
GPU context restore, import/recovery with original media, storage exhaustion,
and interrupted codec exports still require device tests. Last confirmed
APK build: run 47516574947, 188 unit tests and Rust WASM ABI passed.
Newer Android and touch jobs were cancelled by successive commits; latest
changes must pass a fresh CI run before release. No production signing,
Play release, or physical-device verification has been performed.
