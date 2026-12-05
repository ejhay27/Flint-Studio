import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

const built = await build({entryPoints: ['src/brushMask.ts', 'src/masking.ts'], bundle: true, format: 'esm', outdir: 'out', write: false});
const load = name => import('data:text/javascript;base64,' + Buffer.from(built.outputFiles.find(f => f.path.endsWith(name)).text).toString('base64'));
const {createBrushMask, normalizeBrush, BRUSH_LIMITS: limits} = await load('brushMask.js');
const {cloneMask, resetMask, createMask} = await load('masking.js');
const stroke = (patch = {}) => ({mode: 'erase', size: 20, hardness: .75, points: [{x: 10, y: 15}], ...patch});

test('brush starts full and retains an ordinary full-composition rectangle', () => {
  const m = createBrushMask(1920, 1080);
  assert.deepEqual(m.brush, {base: 1, strokes: []});
  assert.deepEqual(m.points.map(({x, y}) => [x, y]), [[0, 0], [1920, 0], [1920, 1080], [0, 1080]]);
  assert.equal(m.shape, 'rectangle'); assert.equal(m.opacity, 1); assert.equal(m.closed, true);
});
test('normalization round-trips JSON without retaining references or unknown fields', () => {
  const input = {base: 1, strokes: [stroke({ignored: true})], ignored: true};
  const result = normalizeBrush(JSON.parse(JSON.stringify(input)));
  assert.deepEqual(result, {base: 1, strokes: [stroke()]});
  result.strokes[0].points[0].x = 900;
  assert.equal(input.strokes[0].points[0].x, 10);
});
test('normalization rejects malformed roots/strokes/points and nonfinite numbers', () => {
  for (const value of [null, false, [], {}, {base: 2, strokes: []}, {base: 1, strokes: 'no'}]) assert.equal(normalizeBrush(value), undefined);
  const result = normalizeBrush({base: 0, strokes: [
    null, stroke({mode: 'paint'}), stroke({size: NaN}), stroke({hardness: Infinity}),
    stroke({points: [null, {x: Infinity, y: 1}, {x: '2', y: 1}]}),
    stroke({points: [{x: 1, y: 2}, {x: NaN, y: 3}]}),
  ]});
  assert.deepEqual(result, {base: 0, strokes: [stroke({points: [{x: 1, y: 2}]})]});
});
test('finite coordinates, diameter and hardness clamp to explicit limits', () => {
  const result = normalizeBrush({base: 1, strokes: [
    stroke({size: -200, hardness: -4, points: [{x: 1e30, y: -1e30}]}),
    stroke({size: 1e30, hardness: 4}),
  ]});
  assert.deepEqual(result.strokes[0], stroke({size: 1, hardness: 0, points: [{x: limits.coordinate, y: -limits.coordinate}]}));
  assert.equal(result.strokes[1].size, limits.size); assert.equal(result.strokes[1].hardness, 1);
});
test('stroke and per-stroke/global point budgets are bounded', () => {
  const one = stroke();
  assert.equal(normalizeBrush({base: 1, strokes: Array(limits.strokes + 20).fill(one)}).strokes.length, limits.strokes);
  const many = stroke({points: Array(limits.pointsPerStroke + 20).fill({x: 1, y: 2})});
  const normalized = normalizeBrush({base: 1, strokes: Array(20).fill(many)});
  assert.ok(normalized.strokes.every(s => s.points.length <= limits.pointsPerStroke));
  assert.equal(normalized.strokes.reduce((n, s) => n + s.points.length, 0), limits.totalPoints);
});
test('clone deeply copies brush/strokes/points, keys and path geometry', () => {
  const mask = createBrushMask(100, 100);
  mask.brush.strokes.push(stroke());
  mask.keys.push({frame: 1, points: mask.points.map(p => ({...p}))});
  const before = structuredClone(mask), copy = cloneMask(mask);
  assert.notEqual(copy.id, mask.id); assert.notEqual(copy.brush, mask.brush);
  copy.brush.strokes[0].points[0].x++; copy.brush.strokes.push(stroke());
  copy.points[0].x++; copy.keys[0].points[0].x++;
  assert.deepEqual(mask, before);
});
test('reset brush clears strokes/refinement/transforms but preserves identity and combination; paths stay paths', () => {
  const mask = createBrushMask(100, 100);
  mask.brush.strokes.push(stroke()); mask.featherX = 10; mask.expansion = -3; mask.x = 40;
  mask.mode = 'intersect'; mask.type = 'luminance';
  const fresh = resetMask(mask, 200, 150);
  assert.deepEqual(fresh.brush, {base: 1, strokes: []});
  assert.equal(fresh.id, mask.id); assert.equal(fresh.name, mask.name); assert.equal(fresh.mode, 'intersect');
  assert.equal(fresh.type, 'luminance'); assert.equal(fresh.featherX, 0); assert.equal(fresh.expansion, 0); assert.equal(fresh.x, 0);
  assert.deepEqual(fresh.points.map(({x, y}) => [x, y]), [[0, 0], [200, 0], [200, 150], [0, 150]]);
  const path = createMask('ellipse', 100, 100);
  assert.equal(cloneMask(path).brush, undefined); assert.equal(resetMask(path, 200, 200).brush, undefined);
});
