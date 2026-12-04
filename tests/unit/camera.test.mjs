import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Euler, Matrix4, PerspectiveCamera, Quaternion, Vector3} from 'three';

const built = await build({entryPoints: ['src/cameraMotion.ts'], bundle: true, format: 'esm', write: false});
const {cameraAt: at, cameraPose: pose, createCameraMove: move} =
  await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));
const width = 1920, height = 1080, rad = Math.PI / 180;
const base = (patch = {}) => ({
  id: 'camera', kind: 'camera', start: 0, duration: 200, x: width / 2, y: height / 2,
  z: 0, scale: 1, rotation: 0, rotationX: 0, rotationY: 0,
  opacity: 1, fov: 45, zoom: 1, keys: [], ...patch,
});
const options = (patch = {}) => ({width, height, start: 10, duration: 30, amount: 30, ...patch});
const close = (a, b, tolerance = 1e-7) => assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);
const vectorClose = (a, b) => a.toArray().forEach((v, i) => close(v, b.toArray()[i]));
const quaternionClose = (a, b) => close(Math.abs(a.dot(b)), 1);
const localQuaternion = layer => new Quaternion().setFromEuler(
  new Euler(layer.rotationX * rad, layer.rotationY * rad, -layer.rotation * rad));
const allMoves = ['orbit', 'dolly', 'truck', 'pedestal', 'pan', 'tilt', 'roll'];

test('defaults are finite, keep legacy z=0 default distance, and do not import React', () => {
  assert.ok(!built.outputFiles[0].text.includes('react.production'));
  const values = at({}, 0, width, height);
  assert.equal(values.fov, 45); assert.equal(values.zoom, 1); assert.equal(values.z, 0);
  const p = pose({}, [], 0, width, height);
  vectorClose(p.position, new Vector3(0, 0, height / (2 * Math.tan(Math.PI / 8))));
  assert.ok(Object.values(values).every(Number.isFinite));
});
test('camera uses the existing centered .8 XY and signed XYZ rotations', () => {
  const layer = base({x: 1000, y: 500, z: -50, rotationX: 20, rotationY: -30, rotation: 40});
  const p = pose(layer, [], 0, width, height);
  vectorClose(p.position, new Vector3(32, 32, -50));
  quaternionClose(p.quaternion, localQuaternion(layer));
});
test('negative Z and small nonzero Z are legal, zoom never translates camera', () => {
  for (const z of [-100, .001, 10]) {
    const p = pose(base({z, zoom: 4}), [], 0, width, height);
    assert.equal(p.position.z, z); assert.equal(p.zoom, 4);
  }
});
test('optical zoom changes projected size, unlike a dolly which changes perspective', () => {
  const renderCamera = zoom => {
    const p = pose(base({z: 1000, zoom}), [], 0, width, height);
    const c = new PerspectiveCamera(p.fov, width / height, .1, 50000);
    c.position.copy(p.position); c.quaternion.copy(p.quaternion); c.zoom = p.zoom;
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    return c;
  };
  const point = new Vector3(100, 0, 0);
  close(point.clone().project(renderCamera(2)).x, 2 * point.clone().project(renderCamera(1)).x);
  assert.equal(renderCamera(2).position.z, renderCamera(1).position.z);
});
test('unsorted sparse tracks hold their own endpoints and fallback missing properties', () => {
  const layer = base({rotationX: 22, keys: [
    {frame: 20, x: 200, zoom: 2}, {frame: 10, x: 100},
    {frame: 5, fov: 30}, {frame: 25, fov: 90},
  ]});
  assert.equal(at(layer, 0, width, height).x, 100);
  assert.equal(at(layer, 30, width, height).x, 200);
  const middle = at(layer, 15, width, height);
  assert.equal(middle.x, 150); assert.equal(middle.fov, 60);
  assert.equal(middle.zoom, 2); assert.equal(middle.rotationX, 22);
});
test('duplicate keys are deterministic and invalid samples never poison a valid track', () => {
  const layer = base({keys: [
    {frame: 10, x: 1}, {frame: 10, x: 2}, {frame: 20, x: 10},
    {frame: NaN, x: 100}, {frame: 15, x: Infinity},
  ]});
  assert.equal(at(layer, 0, width, height).x, 2);
  assert.equal(at(layer, 10, width, height).x, 2);
  assert.equal(at(layer, 15, width, height).x, 6);
});
test('easing receives existing mode/handles, retains overshoot, and holds endpoints', () => {
  const calls = [];
  const ease = (...args) => { calls.push(args); return 1.2; };
  const layer = base({easing: 'Spring', handleIn: .2, handleOut: .8,
    keys: [{frame: 10, x: 0}, {frame: 20, x: 100}]});
  assert.equal(at(layer, 15, width, height, ease).x, 120);
  assert.deepEqual(calls[0], [.5, 'Spring', .2, .8]);
  assert.equal(at(layer, -100, width, height, ease).x, 0);
  assert.equal(at(layer, 100, width, height, ease).x, 100);
  assert.equal(at(layer, 15, width, height, () => NaN).x, 50);
});
test('lens values clamp at all entry points and malformed numerics use finite defaults', () => {
  const layer = base({x: NaN, y: Infinity, z: -Infinity, fov: 1000, zoom: -4,
    keys: [{frame: 10, rotationX: NaN}]});
  const p = pose(layer, [], NaN, NaN, -1);
  assert.equal(p.fov, 120); assert.equal(p.zoom, .1);
  assert.ok([...p.position.toArray(), ...p.quaternion.toArray()].every(Number.isFinite));
  assert.equal(at(base({fov: NaN, zoom: Infinity}), 0, width, height).fov, 45);
  assert.equal(at(base({fov: -100, zoom: 100}), 0, width, height).fov, 10);
  assert.equal(at(base({zoom: 100}), 0, width, height).zoom, 4);
});
test('nested parenting composes translated rotated scaled matrices, including sparse animated parents', () => {
  const grand = base({id: 'grand', kind: 'null', x: 1000, y: 560, z: 20, scale: 1.5,
    rotation: 25, rotationX: 30, rotationY: -20});
  const parent = base({id: 'parent', kind: 'null', parentId: 'grand', x: 800, y: 400,
    z: 40, scale: 2, rotation: -30, rotationY: 15,
    keys: [{frame: 0, x: 800}, {frame: 20, x: 1000}]});
  const camera = base({parentId: 'parent', x: 980, y: 500, z: -30,
    rotation: 10, rotationX: 10});
  const mat = (l, v = l, camera = false) => new Matrix4().compose(
    new Vector3((v.x - width / 2) * .8, -(v.y - height / 2) * .8, v.z),
    localQuaternion(v), new Vector3(...(camera ? [1, 1, 1] : [v.scale, v.scale, v.scale])));
  const expected = mat(grand).multiply(mat(parent, {...parent, x: 900})).multiply(mat(camera, camera, true));
  const p = pose(camera, [camera, parent, grand], 10, width, height);
  const ep = new Vector3(), eq = new Quaternion(), es = new Vector3();
  expected.decompose(ep, eq, es);
  vectorClose(p.position, ep); quaternionClose(p.quaternion, eq);
});
test('missing parents, self links, and nested cycles terminate without duplicating camera transforms', () => {
  const c = base({x: 1000, z: 100, parentId: 'camera'});
  vectorClose(pose(c, [c], 0, width, height).position, new Vector3(32, 0, 100));
  c.parentId = 'missing';
  vectorClose(pose(c, [c], 0, width, height).position, new Vector3(32, 0, 100));
  c.parentId = 'parent';
  const parent = base({id: 'parent', kind: 'null', parentId: 'camera', x: 1000, z: 20});
  vectorClose(pose(c, [c, parent], 0, width, height).position, new Vector3(64, 0, 120));
});
for (const name of allMoves) {
  test(`${name} writes finite ordinary editable keys without mutation or a start jump`, () => {
    const layer = base({rotation: 17, rotationX: 12, rotationY: -23, z: 800,
      keys: [{frame: 0, x: 1000}, {frame: 10, x: 1100}, {frame: 100, x: 1200}]});
    const before = structuredClone(layer);
    const keys = move(layer, name, options());
    assert.deepEqual(layer, before);
    assert.equal(keys.filter(k => k.frame >= 10 && k.frame <= 40).length, 31);
    assert.deepEqual(keys[0], layer.keys[0]); assert.deepEqual(keys.at(-1), layer.keys.at(-1));
    for (const k of keys.filter(k => k.frame >= 10 && k.frame <= 40)) {
      for (const field of ['frame', 'x', 'y', 'z', 'rotation', 'rotationX', 'rotationY',
        'scale', 'opacity', 'fov', 'zoom']) assert.ok(Number.isFinite(k[field]), `${name}.${field}`);
    }
    const initial = pose(layer, [], 10, width, height), generated = pose({...layer, keys}, [], 10, width, height);
    vectorClose(initial.position, generated.position); quaternionClose(initial.quaternion, generated.quaternion);
    const edited = {...layer, keys: keys.map(k => k.frame === 20 ? {...k, fov: 70} : k)};
    assert.equal(at(edited, 20, width, height).fov, 70);
  });
}
test('translation moves use initial rotated camera axes and signed comp-height percentage', () => {
  for (const [name, axis] of [
    ['dolly', new Vector3(0, 0, -1)], ['truck', new Vector3(1, 0, 0)], ['pedestal', new Vector3(0, 1, 0)],
  ]) {
    const layer = base({rotation: 20, rotationX: 30, rotationY: 45, z: 800});
    const keys = move(layer, name, options({amount: -25}));
    const first = pose({...layer, keys}, [], 10, width, height), last = pose({...layer, keys}, [], 40, width, height);
    vectorClose(last.position.clone().sub(first.position), axis.applyQuaternion(localQuaternion(layer)).multiplyScalar(-.25 * height * .8));
    quaternionClose(last.quaternion, first.quaternion);
  }
});
test('pan tilt and roll rotate around view-local axes while holding position and lens', () => {
  for (const [name, axis] of [
    ['pan', new Vector3(0, 1, 0)], ['tilt', new Vector3(1, 0, 0)], ['roll', new Vector3(0, 0, -1)],
  ]) {
    const layer = base({rotation: 20, rotationX: 30, rotationY: 45, z: 800, fov: 60, zoom: 2});
    const keys = move(layer, name, options({amount: 40}));
    const last = pose({...layer, keys}, [], 40, width, height);
    vectorClose(last.position, pose(layer, [], 10, width, height).position);
    quaternionClose(last.quaternion, localQuaternion(layer).multiply(new Quaternion().setFromAxisAngle(axis, 40 * rad)));
    assert.equal(last.fov, 60); assert.equal(last.zoom, 2);
  }
});
test('orbit follows a sampled curved path with constant radius and true origin target', () => {
  const layer = base({z: 1000});
  const keys = move(layer, 'orbit', options({amount: 180, duration: 60}));
  const radius = 1000;
  for (let frame = 10; frame <= 70; frame++) {
    const p = pose({...layer, keys}, [], frame, width, height);
    close(p.position.length(), radius);
    const forward = new Vector3(0, 0, -1).applyQuaternion(p.quaternion);
    close(forward.dot(p.position.clone().normalize()), -1);
  }
  const mid = pose({...layer, keys}, [], 40, width, height).position;
  close(mid.x, radius); close(mid.z, 0);
  assert.ok(Math.abs(mid.x) > 900, 'a straight endpoint chord would pass through the origin');
});
test('orbit preserves an arbitrary initial view offset without a start jump', () => {
  const layer = base({x: 1200, y: 600, z: 900, rotationX: 30, rotationY: 15, rotation: 10});
  const keys = move(layer, 'orbit', options({amount: 90}));
  const initial = pose(layer, [], 10, width, height);
  const last = pose({...layer, keys}, [], 40, width, height);
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
  vectorClose(last.position, initial.position.clone().applyQuaternion(turn));
  quaternionClose(last.quaternion, initial.quaternion.clone().premultiply(turn));
});
test('legacy zero distance materializes safely and a dolly may cross the camera plane', () => {
  const layer = base();
  const keys = move(layer, 'dolly', options({amount: 300}));
  vectorClose(pose(layer, [], 10, width, height).position, pose({...layer, keys}, [], 10, width, height).position);
  assert.ok(pose({...layer, keys}, [], 40, width, height).position.z < 0);
});
test('generated range replaces inclusive keys and preserves sparse outside keys exactly', () => {
  const layer = base({keys: [{frame: 9, fov: 80}, {frame: 10, x: 5}, {frame: 40, x: 10}, {frame: 41, zoom: 3}]});
  const keys = move(layer, 'truck', options());
  assert.deepEqual(keys[0], layer.keys[0]); assert.deepEqual(keys.at(-1), layer.keys.at(-1));
  assert.equal(keys.filter(k => k.frame === 10).length, 1);
  assert.equal(keys.filter(k => k.frame === 40).length, 1);
  assert.notEqual(keys[0], layer.keys[0]);
});
test('range clips to visible integer frames and duration is bounded to 600 intervals', () => {
  const layer = base({start: 20, duration: 10});
  const keys = move(layer, 'truck', options({start: 0, duration: 100}));
  assert.equal(keys[0].frame, 20); assert.equal(keys.at(-1).frame, 29);
  assert.equal(move(base({duration: 10000}), 'pan', options({duration: 1e9})).length, 601);
  assert.equal(move(base(), 'pan', options({duration: .1})).length, 2);
});
test('locked, non-camera, malformed, empty and disjoint requests leave key content unchanged', () => {
  const keys = [{frame: 0, x: 100}];
  for (const patch of [{locked: true}, {kind: 'shape'}, {duration: 0}, {duration: NaN}, {start: 1000}]) {
    const layer = base({...patch, keys});
    assert.deepEqual(move(layer, 'pan', options()), keys);
  }
  for (const patch of [
    {start: NaN}, {start: 1e20}, {duration: Infinity}, {duration: -3}, {amount: NaN},
    {width: 0}, {height: Infinity}, {width: Number.MAX_VALUE}, {start: -100, duration: 10},
  ]) assert.deepEqual(move(base({keys}), 'pan', options(patch)), keys);
  assert.deepEqual(move(base({keys}), 'invalid', options()), keys);
});
test('no-op amount and cancelled draft do not mutate document data', () => {
  const layer = base({rotation: 400, rotationX: 15, z: 500});
  const before = structuredClone(layer);
  const draft = move(layer, 'roll', options({amount: 0}));
  for (const k of draft) quaternionClose(localQuaternion(k), localQuaternion(layer));
  assert.deepEqual(layer, before); // Cancel simply discards this pure returned draft.
});
test('generator evaluates the starting sparse animation with the supplied easing', () => {
  const layer = base({keys: [{frame: 0, x: 0}, {frame: 20, x: 100}]});
  const keys = move(layer, 'pan', options({easeFn: t => t * t}));
  assert.equal(keys.find(k => k.frame === 10).x, 25);
});
test('Euler branch selection avoids a subframe start flip beyond 90 degree yaw', () => {
  const layer = base({rotationX: 27, rotationY: 120, rotation: 400, z: 500});
  for (const name of allMoves) {
    const keys = move(layer, name, options({amount: 0}));
    for (const frame of [10, 10.25, 10.5, 10.75, 11, 39.5, 40]) {
      quaternionClose(pose({...layer, keys}, [], frame, width, height).quaternion, localQuaternion(layer));
    }
  }
});
test('corrupt extreme finite dimensions and parent scales never emit NaN poses', () => {
  const c = base({parentId: 'p', x: -Number.MAX_VALUE, z: Number.MAX_VALUE});
  const p = base({id: 'p', scale: Number.MAX_VALUE, rotationX: 30, rotationY: 20, z: Number.MAX_VALUE});
  for (const size of [[width, height], [Number.MAX_VALUE, Number.MAX_VALUE]]) {
    const out = pose(c, [c, p], 10, ...size);
    assert.ok([...out.position.toArray(), ...out.quaternion.toArray(), out.fov, out.zoom].every(Number.isFinite));
  }
  const extreme = base({x: Number.MAX_VALUE, z: Number.MAX_VALUE});
  const keys = move(extreme, 'orbit', options({amount: 180}));
  assert.ok(keys.every(key => Object.values(key).every(Number.isFinite)));
});
