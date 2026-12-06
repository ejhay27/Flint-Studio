// Collect local, read-only diagnostics from a connected Android test device.
// Usage: node scripts/android-device-snapshot.mjs SERIAL LABEL [OUTPUT_PARENT]
// Repeat with labels such as idle, editing, post-export, resumed and idle-after.
// No installation, process restart, logcat, screenshots or project data collection.
// Output defaults to the OS temporary directory; review reports before sharing.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [serial, label, outputParent, ...extra] = process.argv.slice(2);
if (!serial || !label || extra.length || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(label)) {
  console.error('Usage: node scripts/android-device-snapshot.mjs SERIAL LABEL [OUTPUT_PARENT]');
  process.exit(2);
}

const pkg = 'studio.flint.mobile';
function adb(args) {
  const r = spawnSync('adb', ['-s', serial, ...args], {
    encoding: 'utf8', timeout: 30000, maxBuffer: 16 * 1024 * 1024, windowsHide: true
  });
  return {
    ok: !r.error && r.status === 0,
    stdout: r.stdout ?? '',
    error: r.error?.code ?? (r.status === 0 ? null : 'ADB_EXIT_' + r.status)
  };
}

const state = adb(['get-state']);
if (!state.ok || state.stdout.trim() !== 'device') {
  console.error('Selected device is unavailable or unauthorized. Check adb devices.');
  process.exit(1);
}
const pid = adb(['shell', 'pidof', pkg]);
if (!pid.ok || !pid.stdout.trim()) {
  console.error('Open Flint Studio on the selected device before taking a snapshot.');
  process.exit(1);
}

const parent = resolve(outputParent ?? tmpdir());
mkdirSync(parent, { recursive: true });
const dir = mkdtempSync(join(parent, 'flint-' + label + '-'));
const report = {
  schemaVersion: 1,
  label,
  capturedAt: new Date().toISOString(),
  package: pkg,
  notes: [
    'Each command is sampled sequentially, not atomically.',
    'Memory totals are snapshots (PSS/RSS where Android reports them), not peak usage.',
    'gfxinfo is cumulative and covers Android UI frames, not all WebGL rendering.',
    'WebView renderer memory may be attributed separately; app meminfo is not total device usage.',
    'No device serial, logcat, screenshots or project contents intentionally collected.'
  ],
  samples: {}
};

function sample(name, args, transform = s => s) {
  const result = adb(args);
  report.samples[name] = { ok: result.ok, error: result.error, capturedAt: new Date().toISOString() };
  if (result.ok) {
    const file = name + '.txt';
    writeFileSync(join(dir, file), transform(result.stdout), { encoding: 'utf8', flag: 'wx' });
    report.samples[name].file = file;
  }
}

sample('model', ['shell', 'getprop', 'ro.product.model']);
sample('android-sdk', ['shell', 'getprop', 'ro.build.version.sdk']);
sample('app-version', ['shell', 'dumpsys', 'package', pkg], s =>
  s.split(/\r?\n/).filter(line => /\b(versionName|versionCode)=/.test(line)).join('\n') + '\n');
sample('app-memory', ['shell', 'dumpsys', 'meminfo', pkg]);
sample('system-memory', ['shell', 'cat', '/proc/meminfo']);
sample('ui-frames', ['shell', 'dumpsys', 'gfxinfo', pkg, 'framestats']);

const finalPid = adb(['shell', 'pidof', pkg]);
report.processStable = finalPid.ok && finalPid.stdout.trim() === pid.stdout.trim();
report.complete = report.processStable && Object.values(report.samples).every(s => s.ok);
writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
console.log('Snapshot saved: ' + dir);
if (!report.complete) {
  console.error('Incomplete snapshot or app process changed; inspect report.json and repeat the sample.');
  process.exitCode = 1;
}
