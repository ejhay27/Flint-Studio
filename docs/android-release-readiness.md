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
and interrupted codec exports still require device tests. See [release candidate gate](release-candidate.md) for the latest verified baseline, artifact report and remaining checks. No production signing, store release, or physical-device verification has been performed.

## Physical-device diagnostic protocol

Install the standalone debug APK from the same candidate commit on a test phone
or tablet. Record the build commit and APK SHA-256 from its artifact report.
With Android platform-tools (ADB) and Node.js installed, authorize USB debugging
on the test device and use `adb devices` to identify the intended target.
Open Flint and run:

```sh
node scripts/android-device-snapshot.mjs SERIAL idle
node scripts/android-device-snapshot.mjs SERIAL editing
node scripts/android-device-snapshot.mjs SERIAL post-export
node scripts/android-device-snapshot.mjs SERIAL resumed
node scripts/android-device-snapshot.mjs SERIAL idle-after
```

Run each command at the corresponding point in a manual session, not all at
once. Use the same fixed test project on each device: imported video and image,
audio, several layers, masks, keyframes and effects. Repeat playback, export
at 1080p30, switch projects, background/resume, and reopen after a normal app
restart. Record crashes, visual glitches, editing responsiveness, export time,
output duration/sync, and recovery outcomes separately. Do not deliberately
exhaust storage on a personal device.

The script writes timestamped, uniquely named report folders under the host
temporary directory (or an optional output parent directory). It captures
Android app/system memory, app version, device model and Android UI frame
statistics without resetting counters or modifying the app. An incomplete
snapshot or changed app PID returns a failure exit status. Check reports
locally before sharing them. Compare like-for-like samples from the same build
and device; PSS/RSS snapshots are not peak usage, and Android UI frame data
does not establish WebGL rendering FPS. Use dedicated profiling tools for
peak and renderer-specific measurements. This protocol is not itself proof
of physical-device testing or a production readiness certificate.

## Proxy storage verification

In Asset bins, enable proxy playback, queue eligible local video proxies and
wait for successful generation. Check that storage totals show the current
project separately from all projects (global limit: 64 proxies / 512 MiB).
Use Half or Draft during Android playback, and verify that Full, paused
preview, precision tools and exports use original media.

Pause playback and stop proxy jobs. Open Clear project proxies, cancel once
and verify no change; confirm on a second attempt. Verify the project's
proxy count decreases, unrelated media IDs retain their proxies, and the
original video remains available for preview and export. Projects sharing
an original media ID also share that disposable proxy. Confirm that a
deleted proxy can be regenerated and that portable projects never contain
proxy files. Test with storage constraints and on physical Android devices.
The new cache-management tests do not replace IndexedDB integration or
physical-device verification.
