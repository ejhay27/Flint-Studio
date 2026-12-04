import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'flint-history-'));
const bundle = await build({ entryPoints: ['src/editHistory.ts'], bundle: true, format: 'esm', write: false, logLevel: 'silent' });
const file = join(dir, 'history.mjs');
writeFileSync(file, bundle.outputFiles[0].text);
const { createEditHistory, editHistoryReducer: reduce } = await import(file);
const clip = (id = 'a', patch = {}) => ({
  id, name: id, kind: 'video', src: 'blob:original', start: 0, duration: 60,
  locked: false, visible: true, color: '#fff', x: 0, y: 0, z: 0, scale: 1,
  rotation: 0, rotationX: 0, rotationY: 0, opacity: 1, volume: 1, fov: 45, zoom: 1,
  keys: [{ frame: 0, x: 0 }, { frame: 60, x: 100 }], ...patch,
});
const project = (layers = [clip()]) => ({
  name: 'Test', width: 1920, height: 1080, fps: 30, duration: 10,
  layers, transitions: [], markers: [],
});
const commit = (state, update) => reduce(state, { type: 'commit', update });
const undo = state => reduce(state, { type: 'undo' });
const redo = state => reduce(state, { type: 'redo' });
const patchLayer = patch => p => ({ ...p, layers: p.layers.map(l => l.id === 'a' ? { ...l, ...patch } : l) });
const clone = value => JSON.parse(JSON.stringify(value));
function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

test('creation and empty undo/redo retain the supplied snapshot', () => {
  const p = freeze(project());
  const state = freeze(createEditHistory(p));
  assert.equal(state.present, p);
  assert.deepEqual([state.past, state.future], [[], []]);
  assert.equal(undo(state), state);
  assert.equal(redo(state), state);
});

test('frozen input survives commit, undo and redo with exact snapshot identity', () => {
  const initial = freeze(createEditHistory(project()));
  const edited = freeze(commit(initial, patchLayer({ x: 50 })));
  assert.equal(edited.past[0], initial.present);
  assert.equal(initial.present.layers[0].x, 0);
  const back = freeze(undo(edited));
  assert.equal(back.present, initial.present);
  assert.equal(back.future[0], edited.present);
  const forward = redo(back);
  assert.equal(forward.present, edited.present);
  assert.equal(forward.past[0], initial.present);
});

test('rapid sequential functional commits use the latest present and cap past at 40', () => {
  let state = createEditHistory(project());
  for (let i = 0; i < 105; i++) {
    state = commit(freeze(state), p => ({ ...p, duration: p.duration + 1 }));
  }
  assert.equal(state.present.duration, 115);
  assert.equal(state.past.length, 40);
  assert.equal(state.past[0].duration, 75);
  for (let i = 0; i < 40; i++) state = undo(freeze(state));
  assert.equal(state.present.duration, 75);
  assert.equal(state.future.length, 40);
  assert.equal(undo(state), state);
  for (let i = 0; i < 40; i++) state = redo(freeze(state));
  assert.equal(state.present.duration, 115);
  assert.equal(state.past.length, 40);
  assert.equal(redo(state), state);
});

test('identity and deep fresh-array noops preserve the whole state and redo', () => {
  const state = freeze(undo(commit(createEditHistory(project()), patchLayer({ x: 20 }))));
  assert.equal(commit(state, p => p), state);
  assert.equal(commit(state, clone), state);
  assert.equal(commit(state, p => ({
    markers: [], transitions: [], layers: p.layers.map(l => ({ ...l, keys: l.keys.map(k => ({ ...k })) })),
    duration: p.duration, fps: p.fps, height: p.height, width: p.width, name: p.name,
  })), state, 'object property insertion order is irrelevant');
  assert.equal(redo(state).present.layers[0].x, 20);
});

test('a divergent edit clears redo but does not alter the abandoned branch', () => {
  const first = commit(createEditHistory(project()), patchLayer({ x: 20 }));
  const state = freeze(undo(first));
  const divergent = commit(state, patchLayer({ y: 30 }));
  assert.deepEqual(divergent.future, []);
  assert.equal(redo(divergent), divergent);
  assert.equal(state.future[0], first.present);
  assert.equal(first.present.layers[0].y, 0);
});

const lockedProject = () => project([clip('a', {
  locked: true, group: 'group', parentId: 'parent',
  compLayers: [clip('child')],
  effects: [{ uid: 'fx', type: 'blur', params: { amount: 2 }, keys: [] }],
}), clip('b')]);

for (const [label, patch] of [
  ['transform', { x: 10 }],
  ['timing', { start: 5 }],
  ['source', { src: 'blob:other' }],
  ['graph key', { keys: [{ frame: 0, x: 25 }] }],
  ['group membership', { group: 'other' }],
  ['parent reference', { parentId: 'other' }],
  ['precomp content', { compLayers: [clip('child', { x: 10 })] }],
  ['nested flag', { compLayers: [clip('child', { visible: false })] }],
  ['effect content', { effects: [{ uid: 'fx', type: 'blur', params: { amount: 3 }, keys: [] }] }],
  ['unlock and edit', { locked: false, x: 10 }],
]) {
  test(`currently locked ${label} change rejects the entire commit and preserves redo`, () => {
    const p = lockedProject();
    const state = freeze({ present: p, past: [project()], future: [project()] });
    assert.equal(commit(state, original => ({
      ...patchLayer(patch)(original), name: 'must also be rejected',
    })), state);
  });
}

test('locked removal, ID replacement and wrapping in a precomp are blocked', () => {
  const state = freeze(createEditHistory(lockedProject()));
  assert.equal(commit(state, p => ({ ...p, layers: p.layers.slice(1) })), state);
  assert.equal(commit(state, patchLayer({ id: 'replacement' })), state);
  assert.equal(commit(state, p => ({ ...p, layers: [clip('wrapper', { kind: 'comp', compLayers: p.layers })] })), state);
});

test('all four top-level flags are legal; unlock must precede a content edit', () => {
  const state = freeze(createEditHistory(lockedProject()));
  const flags = commit(state, patchLayer({ visible: false, muted: true, solo: true }));
  assert.notEqual(flags, state);
  assert.equal(flags.present.layers[0].locked, true);
  const unlocked = freeze(commit(flags, patchLayer({ locked: false })));
  const edited = commit(unlocked, patchLayer({ x: 10 }));
  assert.equal(edited.present.layers[0].x, 10);
  assert.equal(undo(unlocked).present, flags.present, 'undo may restore locked state');
  assert.equal(redo(undo(edited)).present, edited.present);
});

test('unlocked edits remain legal beside a deeply cloned locked layer', () => {
  const state = freeze(createEditHistory(lockedProject()));
  const next = commit(state, p => ({ ...clone(p), layers: clone(p.layers).map(l => l.id === 'b' ? { ...l, x: 8 } : l) }));
  assert.equal(next.present.layers[1].x, 8);
  assert.equal(next.past[0], state.present);
});

const ordered = () => createEditHistory(project([
  clip('a'), clip('b'), clip('lock', { locked: true }), clip('c'), clip('d'), clip('lock2', { locked: true }),
]));
const reorder = ids => p => ({ ...p, layers: ids.map(id => p.layers.find(l => l.id === id)) });
test('locked rows block crossing by either locked or unlocked existing peers', () => {
  const state = freeze(ordered());
  for (const ids of [
    ['a', 'lock', 'b', 'c', 'd', 'lock2'],
    ['a', 'b', 'c', 'lock', 'd', 'lock2'],
    ['a', 'b', 'lock2', 'c', 'd', 'lock'],
    ['lock', 'a', 'b', 'c', 'd', 'lock2'],
  ]) assert.equal(commit(state, reorder(ids)), state);
  assert.equal(commit(state, p => {
    const next = reorder(['a', 'b', 'c', 'lock', 'd', 'lock2'])(p);
    return { ...next, layers: next.layers.map(l => ({ ...l, locked: false })) };
  }), state, 'unlock plus crossing cannot bypass the barrier');
});

test('same-side reorders and unlocked insertions/deletions can shift locked indices', () => {
  const state = freeze(ordered());
  const sameSide = commit(state, reorder(['b', 'a', 'lock', 'd', 'c', 'lock2']));
  assert.notEqual(sameSide, state);
  const changed = commit(state, p => ({
    ...p, layers: [clip('new-before'), p.layers[1], p.layers[2], clip('new-after'), p.layers[5]],
  }));
  assert.deepEqual(changed.present.layers.map(l => l.id), ['new-before', 'b', 'lock', 'new-after', 'lock2']);
  const shifted = commit(state, p => ({ ...p, layers: p.layers.filter(l => l.id !== 'a') }));
  assert.deepEqual(shifted.present.layers.map(l => l.id), ['b', 'lock', 'c', 'd', 'lock2']);
});

test('undo/redo restore snapshots without consulting current locks or barriers', () => {
  const initial = freeze(createEditHistory(project([clip('a'), clip('b')])));
  const moved = commit(initial, reorder(['b', 'a']));
  const locked = freeze(commit(moved, p => ({ ...p, layers: p.layers.map(l => ({ ...l, locked: true })) })));
  const back = undo(locked);
  assert.equal(back.present, moved.present);
  assert.equal(undo(back).present, initial.present);
  assert.equal(redo(redo(undo(back))).present, locked.present);
});

test('trusted hydration updates every snapshot including nested locked media without an entry', () => {
  const initial = createEditHistory(project([clip('a', { locked: true, kind: 'audio', compLayers: [clip('nested')] })]));
  let state = commit(initial, p => ({ ...p, name: 'One' }));
  state = commit(state, p => ({ ...p, name: 'Two' }));
  state = commit(state, p => ({ ...p, name: 'Three' }));
  state = freeze(undo(state));
  let calls = 0;
  const mapLayers = layers => layers.map(l => ({
    ...l, src: 'blob:restored', audioDuration: 12, peaks: [.1, .8],
    ...(l.compLayers && { compLayers: mapLayers(l.compLayers) }),
  }));
  const hydrated = freeze(reduce(state, { type: 'hydrate', update: p => {
    calls++;
    return { ...p, layers: mapLayers(p.layers) };
  } }));
  assert.equal(calls, 4);
  assert.deepEqual([hydrated.past.length, hydrated.future.length], [2, 1]);
  for (const p of [hydrated.present, ...hydrated.past, ...hydrated.future]) {
    assert.equal(p.layers[0].src, 'blob:restored');
    assert.equal(p.layers[0].compLayers[0].src, 'blob:restored');
    assert.deepEqual(p.layers[0].peaks, [.1, .8]);
  }
  assert.equal(state.present.layers[0].src, 'blob:original');
  assert.equal(undo(hydrated).present.layers[0].src, 'blob:restored');
  assert.equal(redo(hydrated).present.layers[0].src, 'blob:restored');
  assert.equal(reduce(hydrated, { type: 'hydrate', update: clone }), hydrated);
});

test('hydration still reaches history when present is already hydrated', () => {
  const p = project();
  const state = freeze({ present: { ...p, name: 'ready' }, past: [p], future: [p] });
  const next = reduce(state, { type: 'hydrate', update: p => ({ ...p, name: 'ready' }) });
  assert.equal(next.present, state.present);
  assert.equal(next.past[0].name, 'ready');
  assert.equal(next.future[0].name, 'ready');
});

test('replace starts a clean scope even for an equal document; restore returns exact saved scope', () => {
  const saved = freeze(undo(commit(createEditHistory(project()), patchLayer({ x: 5 }))));
  const child = freeze(project([clip('child')]));
  const replaced = reduce(saved, { type: 'replace', project: child });
  assert.equal(replaced.present, child);
  assert.deepEqual([replaced.past, replaced.future], [[], []]);
  const childEdit = freeze(commit(replaced, p => ({ ...p, name: 'Child edit' })));
  const restored = reduce(childEdit, { type: 'restore', state: saved });
  assert.equal(restored, saved);
  assert.equal(redo(restored).present.layers[0].x, 5);
  const same = reduce(saved, { type: 'replace', project: saved.present });
  assert.equal(same.present, saved.present);
  assert.deepEqual([same.past, same.future], [[], []]);
});
