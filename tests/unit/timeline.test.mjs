import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'flint-timeline-'));
const bundle = await build({ entryPoints: ['src/timelineEdits.ts'], bundle: true, format: 'esm', write: false, logLevel: 'silent' });
const file = join(dir, 'timeline.mjs');
writeFileSync(file, bundle.outputFiles[0].text);
const { moveLayers, trimLayer, splitLayer, deleteLayers, snapFrame, reorderLayers } = await import(file);
const clip = (id = 'a', patch = {}) => ({
  id, name: id, kind: 'video', src: 'blob:original', start: 30, duration: 60,
  locked: false, visible: true, color: '#fff', x: 0, y: 0, z: 0, scale: 1,
  rotation: 0, rotationX: 0, rotationY: 0, opacity: 1, volume: 1, fov: 45, zoom: 1,
  keys: [{ frame: 0, x: 0 }, { frame: 120, x: 100 }], ...patch,
});
const animated = () => clip('a', {
  audioKeys: [{ frame: 35, volume: .5 }],
  effects: [{ uid: 'e', type: 'blur', params: {}, keys: [{ frame: 36, params: { blur: 3 } }] }],
  masks: [{ id: 'm', keys: [{ frame: 37, points: [] }] }],
  cornerPin: { enabled: true, keys: [{ frame: 38, tl: { x: 1, y: 2 } }] },
  textAnimations: [{ start: 39, delay: .2, duration: 20, stagger: 2 }],
  track: { start: 30, end: 90, frames: [{ frame: 40, points: [] }] },
  stabilize: { frames: [{ frame: 41, dx: 2 }] },
  compLayers: [clip('child', { locked: true })],
  beats: [0.5, 1], peaks: [.1, .5], audioOffset: 10,
});
function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

test('move shifts every absolute key family without mutating input or source-relative data', () => {
  const original = freeze(animated());
  const [moved] = moveLayers([original], ['a'], 10, 30, 300);
  assert.equal(moved.start, 40);
  assert.deepEqual(moved.keys.map(k => k.frame), [10, 130]);
  assert.equal(moved.audioKeys[0].frame, 45);
  assert.equal(moved.effects[0].keys[0].frame, 46);
  assert.equal(moved.masks[0].keys[0].frame, 47);
  assert.equal(moved.cornerPin.keys[0].frame, 48);
  assert.deepEqual(moved.textAnimations[0], { start: 49, delay: .2, duration: 20, stagger: 2 });
  assert.deepEqual([moved.track.start, moved.track.end, moved.track.frames[0].frame], [40, 100, 50]);
  assert.equal(moved.stabilize.frames[0].frame, 51);
  assert.equal(moved.compLayers, original.compLayers, 'nested composition time is local to its parent');
  assert.equal(moved.audioOffset, 10);
  assert.equal(moved.beats, original.beats);
  assert.equal(moved.peaks, original.peaks);
});

test('group move clamps one delta at both composition edges and skips locked clips', () => {
  const layers = freeze([clip('a', { start: 10 }), clip('b', { start: 100 }), clip('locked', { locked: true, start: 0 })]);
  assert.deepEqual(moveLayers(layers, ['a', 'b', 'locked'], -50, 30, 180).map(l => l.start), [0, 90, 0]);
  const moved = moveLayers(layers, ['a', 'b', 'locked'], 50, 30, 180);
  assert.deepEqual(moved.map(l => l.start), [30, 120, 0]);
  assert.equal(moved[2], layers[2]);
});

test('move rounds frame deltas and safely ignores absent selection and invalid input', () => {
  const layers = [clip()];
  assert.equal(moveLayers(layers, ['a'], 1.6, 30, 300)[0].start, 32);
  assert.equal(moveLayers(layers, ['missing'], 10, 30, 300), layers);
  assert.equal(moveLayers(layers, ['a'], NaN, 30, 300), layers);
  assert.equal(moveLayers(layers, ['a'], 10, 30, 20), layers);
});

test('head trim uses video frame in-points and rate, retaining absolute curves', () => {
  const original = freeze(clip('a', { trimStart: 15, speed: 2 }));
  const trimmed = trimLayer(original, 'start', 45, 30, 300);
  assert.deepEqual([trimmed.start, trimmed.duration, trimmed.inPoint, trimmed.trimStart], [45, 45, 45, 45]);
  assert.equal(trimmed.keys, original.keys);
  assert.equal(trimmed.src, original.src);
  const extended = trimLayer(original, 'start', 0, 30, 300);
  assert.deepEqual([extended.start, extended.duration, extended.inPoint], [23, 67, 1]);
});

test('head trim gives inPoint precedence and falls back to rate', () => {
  const trimmed = trimLayer(clip('a', { inPoint: 20, trimStart: 99, rate: .5 }), 'start', 40, 30, 300);
  assert.equal(trimmed.inPoint, 25);
  assert.equal(trimmed.trimStart, 25);
});

test('audio head trim adds frames and cannot extend into negative source time', () => {
  const audio = freeze(clip('a', { kind: 'audio', audioOffset: 10 }));
  const trimmed = trimLayer(audio, 'start', 45, 60, 300);
  assert.equal(trimmed.audioOffset, 25);
  const extended = trimLayer(audio, 'start', 0, 60, 300);
  assert.deepEqual([extended.start, extended.audioOffset], [20, 0]);
  assert.equal(trimmed.keys, audio.keys);
});

test('head trim on generated layers extends to zero and keeps absolute text animation starts', () => {
  const layer = freeze(clip('a', { kind: 'text', textAnimations: [{ start: 40 }] }));
  const trimmed = trimLayer(layer, 'start', -10, 30, 300);
  assert.deepEqual([trimmed.start, trimmed.duration], [0, 90]);
  assert.equal(trimmed.textAnimations, layer.textAnimations);
});

test('both trim edges enforce one frame, end clamps to total, locked clips are untouched', () => {
  const layer = clip();
  assert.equal(trimLayer(layer, 'start', 999, 30, 300).duration, 1);
  assert.equal(trimLayer(layer, 'end', -10, 30, 300).duration, 1);
  assert.equal(trimLayer(layer, 'end', 999, 30, 300).duration, 270);
  assert.equal(trimLayer(layer, 'end', NaN, 30, 300), layer);
  const locked = clip('a', { locked: true });
  assert.equal(trimLayer(locked, 'start', 45, 30, 300), locked);
  assert.equal(trimLayer(locked, 'end', 45, 30, 300), locked);
});

test('split preserves full key curves on both halves and advances only the right source offset', () => {
  const layer = freeze({ ...animated(), inPoint: 12, rate: 2 });
  const [left, right] = splitLayer(layer, 60, 30, 'right');
  assert.deepEqual([left.start, left.duration, right.start, right.duration], [30, 30, 60, 30]);
  assert.deepEqual([left.inPoint, right.inPoint], [12, 72]);
  for (const key of ['keys', 'audioKeys', 'effects', 'masks', 'cornerPin', 'textAnimations', 'track', 'stabilize', 'compLayers']) {
    assert.equal(left[key], layer[key]);
    assert.equal(right[key], layer[key]);
  }
  assert.equal(right.src, layer.src);
  assert.equal(right.id, 'right');
  assert.equal(left.id, layer.id);
  // Both sides keep the same interpolation segment, including keys outside the clip.
  const evaluate = (l, frame) => l.keys[0].x + (l.keys[1].x - l.keys[0].x) * (frame - l.keys[0].frame) / (l.keys[1].frame - l.keys[0].frame);
  for (const frame of [30, 59, 60, 89]) assert.equal(evaluate(frame < 60 ? left : right, frame), evaluate(layer, frame));
});

test('audio split preserves source metadata and frame offset', () => {
  const audio = clip('a', { kind: 'audio', audioOffset: 15, assetId: 'cached', beats: [1], audioDuration: 10 });
  const [left, right] = splitLayer(audio, 31, 60, 'b');
  assert.deepEqual([left.duration, right.duration, right.audioOffset], [1, 59, 16]);
  assert.equal(right.assetId, 'cached');
  assert.equal(right.beats, audio.beats);
  assert.equal(right.audioDuration, 10);
});

test('split refuses locked clips, endpoints, outside cuts and duplicate ids', () => {
  const layer = clip();
  for (const frame of [0, 30, 90, 100, NaN]) assert.deepEqual(splitLayer(layer, frame, 30, 'b'), [layer]);
  assert.deepEqual(splitLayer(layer, 60, 30, 'a'), [layer]);
  const locked = clip('a', { locked: true });
  assert.deepEqual(splitLayer(locked, 60, 30, 'b'), [locked]);
});

test('plain delete preserves locked selected clips and leaves other clips unchanged', () => {
  const layers = freeze([clip(), clip('b'), clip('c', { locked: true })]);
  assert.deepEqual(deleteLayers(layers, ['a', 'c'], false), [layers[1], layers[2]]);
  assert.equal(deleteLayers(layers, ['missing'], true), layers);
});

test('ripple closes union of overlapping deleted intervals exactly once and shifts all absolute data', () => {
  const survivor = animated();
  survivor.id = 'survivor'; survivor.start = 100;
  const layers = freeze([clip('a', { start: 10, duration: 30 }), clip('b', { start: 20, duration: 40 }), survivor]);
  const [shifted] = deleteLayers(layers, ['a', 'b'], true);
  assert.equal(shifted.start, 50);
  assert.equal(shifted.duration, survivor.duration);
  assert.equal(shifted.keys[0].frame, -50, 'outside keys are not clamped or discarded');
  assert.equal(shifted.effects[0].keys[0].frame, -14);
  assert.equal(shifted.textAnimations[0].start, -11);
  assert.equal(shifted.audioOffset, 10);
});

test('ripple handles disjoint ranges, clips starting inside them, and locked survivors', () => {
  const layers = freeze([
    clip('d1', { start: 10, duration: 10 }), clip('d2', { start: 30, duration: 10 }),
    clip('before', { start: 5 }), clip('inside', { start: 15 }), clip('after', { start: 50 }),
    clip('locked', { start: 50, locked: true }),
  ]);
  const result = deleteLayers(layers, ['d1', 'd2', 'locked'], true);
  assert.deepEqual(result.map(l => l.start), [5, 10, 30, 50]);
  assert.ok(result.every(l => l.duration === 60));
  assert.equal(result[3], layers[5]);
});

test('snap uses nearest inclusive target, deterministic lower tie, and ignores invalid targets', () => {
  assert.equal(snapFrame(20, [18, 21, 23], 2), 21);
  assert.equal(snapFrame(20, [22, 18], 2), 18);
  assert.equal(snapFrame(20, [18, 22], 2), 18);
  assert.equal(snapFrame(20, [22], 1), 20);
  assert.equal(snapFrame(20, [], 3), 20);
  assert.equal(snapFrame(20, [NaN, Infinity, 21], 1), 21);
  assert.equal(snapFrame(20, [21], -1), 20);
  assert.equal(snapFrame(20, [20], 0), 20);
});

const order = layers => layers.map(l => l.id).join('');
test('reorder moves contiguous and disjoint selection one row without reversing it', () => {
  const layers = freeze('abcde'.split('').map(id => clip(id)));
  assert.equal(order(reorderLayers(layers, ['b', 'c'], -1)), 'bcade');
  assert.equal(order(reorderLayers(layers, ['b', 'c'], 1)), 'adbce');
  assert.equal(order(reorderLayers(layers, ['b', 'd'], -1)), 'badce');
  assert.equal(order(reorderLayers(layers, ['b', 'd'], 1)), 'acbed');
  assert.equal(order(layers), 'abcde');
});

test('reorder honors edges and locked row barriers even if selected', () => {
  const layers = freeze('abcde'.split('').map(id => clip(id, { locked: id === 'c' })));
  assert.equal(order(reorderLayers(layers, ['a', 'b', 'c'], 1)), 'abcde');
  assert.equal(order(reorderLayers(layers, ['c', 'd', 'e'], -1)), 'abcde');
  assert.equal(order(reorderLayers(layers, ['a'], -1)), 'abcde');
  assert.equal(order(reorderLayers(layers, ['e'], 1)), 'abcde');
  assert.equal(order(reorderLayers(layers, [], -1)), 'abcde');
});
