import {Euler, Matrix4, Quaternion, Vector3} from 'three';

export type CameraValues = {
  x: number; y: number; z: number; scale: number;
  rotation: number; rotationX: number; rotationY: number;
  opacity: number; fov: number; zoom: number;
};
export type CameraKey = CameraValues & {frame: number};
/** Structural subset of Layer: no editor/React dependency, and sparse keys are legal. */
export type CameraLayer = Partial<CameraValues> & {
  id?: string; kind?: string; parentId?: string; start?: number; duration?: number;
  locked?: boolean; easing?: string; handleIn?: number; handleOut?: number;
  keys?: ReadonlyArray<Partial<CameraValues> & {frame: number}>;
};
export type CameraEase = (t: number, mode?: string, handleIn?: number, handleOut?: number) => number;
export type CameraMove = 'orbit' | 'dolly' | 'truck' | 'pedestal' | 'pan' | 'tilt' | 'roll';
export type CameraMoveOptions = {
  width: number; height: number; start: number; duration: number; amount: number;
  easeFn?: CameraEase;
};
const finite = (n: unknown, fallback: number): number =>
  typeof n === 'number' && Number.isFinite(n) ? n : fallback;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const radians = Math.PI / 180;
const linear: CameraEase = t => t;
const dimensions = (width: number, height: number) => ({
  width: Math.max(1, finite(width, 1920)), height: Math.max(1, finite(height, 1080)),
});
const defaultZ = (height: number) => finite(height / (2 * Math.tan(Math.PI / 8)), 1080 / (2 * Math.tan(Math.PI / 8)));
const properties: (keyof CameraValues)[] = [
  'x', 'y', 'z', 'scale', 'rotation', 'rotationX', 'rotationY', 'opacity', 'fov', 'zoom',
];

/** Absolute timeline frames; each sparse property is an independent endpoint-held track.
 * Pass the editor's easing callback to retain its existing curves (including overshoot).
 * z=0 retains the legacy default-distance sentinel; negative z is never clamped.
 */
export function cameraAt(
  layer: CameraLayer, frame: number, width: number, height: number, easeFn: CameraEase = linear,
): CameraValues {
  const size = dimensions(width, height);
  const defaults: CameraValues = {
    x: size.width / 2, y: size.height / 2, z: 0, scale: 1,
    rotation: 0, rotationX: 0, rotationY: 0, opacity: 1, fov: 45, zoom: 1,
  };
  const result = {...defaults};
  const keys = (layer.keys || []).filter(k => k && Number.isFinite(k.frame))
    .slice().sort((a, b) => a.frame - b.frame);
  const at = finite(frame, 0);
  for (const prop of properties) {
    result[prop] = finite(layer[prop], defaults[prop]);
    const track = [...new Map(keys
      .filter(k => typeof k[prop] === 'number' && Number.isFinite(k[prop]))
      .map(k => [k.frame, k])).values()];
    if (!track.length) continue;
    // Last duplicate at a frame wins deterministically.
    let left = track[0], right = left;
    for (const key of track) {
      if (key.frame <= at) left = key;
      if (key.frame > at) { right = key; break; }
      right = key;
    }
    if (at < track[0].frame) left = right = track[0];
    if (at >= track[track.length - 1].frame) left = right = track[track.length - 1];
    const t = left === right ? 0 : (at - left.frame) / (right.frame - left.frame);
    const eased = t === 0 || t === 1 ? t :
      finite(easeFn(t, layer.easing, layer.handleIn, layer.handleOut), t);
    result[prop] = finite(Number(left[prop]) + (Number(right[prop]) - Number(left[prop])) * eased, result[prop]);
  }
  result.fov = clamp(result.fov, 10, 120);
  result.zoom = clamp(result.zoom, .1, 4);
  return result;
}

function orientation(value: CameraValues) {
  return new Quaternion().setFromEuler(new Euler(
    value.rotationX * radians, value.rotationY * radians, -value.rotation * radians, 'XYZ',
  ));
}
function position(value: CameraValues, width: number, height: number, camera: boolean) {
  return new Vector3(
    finite((value.x - width / 2) * .8, 0), finite(-(value.y - height / 2) * .8, 0),
    camera && value.z === 0 ? defaultZ(height) : value.z,
  );
}

/** Full ordinary-layer parent matrix composition, not additive parenting.
 * A missing parent ends the chain; each node is visited once, so malformed cycles terminate.
 * Lens zoom is returned separately: assign camera.zoom, never divide position.z by it.
 */
export function cameraPose(
  layer: CameraLayer, layers: readonly CameraLayer[], frame: number,
  width: number, height: number, easeFn: CameraEase = linear,
) {
  const size = dimensions(width, height);
  const value = cameraAt(layer, frame, size.width, size.height, easeFn);
  const matrix = new Matrix4().compose(
    position(value, size.width, size.height, true), orientation(value), new Vector3(1, 1, 1),
  );
  const seen = new Set<CameraLayer>([layer]);
  const ids = new Set(layer.id ? [layer.id] : []);
  let parentId = layer.parentId;
  while (parentId) {
    if (ids.has(parentId)) break;
    ids.add(parentId);
    const parent = layers.find(item => item.id === parentId);
    if (!parent || seen.has(parent)) break;
    seen.add(parent);
    const v = cameraAt(parent, frame, size.width, size.height, easeFn);
    // Match ordinary layers: their zero scale historically means unit scale.
    const s = v.scale || 1;
    const composed = matrix.clone().premultiply(new Matrix4().compose(
      position(v, size.width, size.height, false), orientation(v), new Vector3(s, s, s),
    ));
    // Corrupt extreme finite values may overflow matrix multiplication; ignore that
    // parent transform rather than passing NaN/Infinity into the renderer.
    if (composed.elements.every(Number.isFinite)) matrix.copy(composed);
    parentId = parent.parentId;
  }
  const worldPosition = new Vector3(), quaternion = new Quaternion(), scale = new Vector3();
  matrix.decompose(worldPosition, quaternion, scale);
  if (!quaternion.toArray().every(Number.isFinite)) quaternion.copy(orientation(value));
  quaternion.normalize();
  return {position: worldPosition, quaternion, fov: value.fov, zoom: value.zoom};
}

/** Returns full ordinary editable keys, never mutating the input.
 * Moves are in camera-local axes within parent space, not world space.
 * Translation amount is signed percent of composition height; angular amount is degrees.
 * Orbit rotates position AND view around parent-space composition origin. If initially
 * aimed at the origin it stays exactly targeted; otherwise its original aim offset is
 * preserved to avoid a first-frame jump. No opaque renderer mode is introduced.
 *
 * Range is inclusive, integer frames, clipped to layer [start,start+duration), at most
 * 600 intervals. Locked, non-camera, invalid and disjoint requests are no-ops.
 * Caller owns confirmation/cancel/history: compute a draft and commit keys only on Apply.
 */
export function createCameraMove(
  layer: CameraLayer, move: CameraMove, options: CameraMoveOptions,
): CameraKey[] {
  // Outside keys keep their original sparse fields; the return's full-key type matches
  // the legacy editor Key[] (which already accepts sparse keys at runtime).
  const original = (layer.keys || []).map(k => ({...k}));
  const unchanged = () => original as CameraKey[];
  if (layer.locked || (layer.kind && layer.kind !== 'camera') ||
      !['orbit', 'dolly', 'truck', 'pedestal', 'pan', 'tilt', 'roll'].includes(move) ||
      !Number.isFinite(options.start) || !Number.isFinite(options.duration) ||
      !Number.isFinite(options.amount) || options.duration <= 0 ||
      !Number.isFinite(options.width) || !Number.isFinite(options.height) ||
      options.width <= 0 || options.height <= 0 ||
      options.width > Number.MAX_SAFE_INTEGER || options.height > Number.MAX_SAFE_INTEGER) return unchanged();
  const layerStart = Math.max(0, Math.ceil(finite(layer.start, 0)));
  const layerEnd = layer.duration === undefined ? Infinity :
    Math.ceil(finite(layer.start, 0) + finite(layer.duration, 0)) - 1;
  const requestedStart = Math.round(options.start);
  const requestedEnd = requestedStart + clamp(Math.round(options.duration), 1, 600);
  const start = Math.max(layerStart, requestedStart);
  const end = Math.min(layerEnd, requestedEnd);
  if (end <= start || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return unchanged();
  const {width, height} = options;
  const initial = cameraAt(layer, start, width, height, options.easeFn);
  const p0 = position(initial, width, height, true);
  const q0 = orientation(initial);
  const amount = clamp(options.amount, -1000, 1000);
  const angular = ['orbit', 'pan', 'tilt', 'roll'].includes(move);
  const total = angular ? amount * radians : amount / 100 * height * .8;
  const axis = move === 'dolly' ? new Vector3(0, 0, -1) :
    move === 'truck' || move === 'tilt' ? new Vector3(1, 0, 0) :
    move === 'roll' ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0);
  const direction = axis.clone().applyQuaternion(q0);
  const generated: CameraKey[] = [];
  let previous = {rotationX: initial.rotationX, rotationY: initial.rotationY, rotation: initial.rotation};
  const unwrap = (degrees: number, near: number) => degrees + Math.round((near - degrees) / 360) * 360;
  // Sample every integer frame: editable true curved orbit, no endpoint-only chord.
  for (let frame = start; frame <= end; frame++) {
    const t = (frame - start) / (end - start);
    const p = p0.clone(), q = q0.clone();
    if (move === 'orbit') {
      const turn = new Quaternion().setFromAxisAngle(axis, total * t);
      p.applyQuaternion(turn);
      q.premultiply(turn);
    } else if (angular) {
      q.multiply(new Quaternion().setFromAxisAngle(axis, total * t));
    } else {
      p.addScaledVector(direction, total * t);
    }
    const e = new Euler().setFromQuaternion(q, 'XYZ');
    // XYZ has two equivalent Euler branches. Choose the nearest one so a camera
    // already past 90 degrees does not acquire an interpolated half-turn at start.
    const candidates = [
      [e.x / radians, e.y / radians, -e.z / radians],
      [e.x / radians + 180, 180 - e.y / radians, -e.z / radians - 180],
    ].map(([rx, ry, rz]) => ({
      rotationX: unwrap(rx, previous.rotationX),
      rotationY: unwrap(ry, previous.rotationY),
      rotation: unwrap(rz, previous.rotation),
    }));
    const distance = (v: typeof previous) => (v.rotationX - previous.rotationX) ** 2 +
      (v.rotationY - previous.rotationY) ** 2 + (v.rotation - previous.rotation) ** 2;
    const {rotationX, rotationY, rotation} =
      distance(candidates[0]) <= distance(candidates[1]) ? candidates[0] : candidates[1];
    // z=0 is reserved by legacy files. A microscopic offset avoids a default-distance
    // discontinuity when a move crosses the actual camera plane, without a migration.
    const z = p.z === 0 ? Number.EPSILON : p.z;
    const key: CameraKey = {
      ...initial, frame, x: p.x / .8 + width / 2, y: -p.y / .8 + height / 2, z,
      rotationX, rotationY, rotation,
    };
    if (frame === start) Object.assign(key, previous);
    if (!Object.values(key).every(Number.isFinite)) return unchanged();
    previous = {rotationX: key.rotationX, rotationY: key.rotationY, rotation: key.rotation};
    generated.push(key);
  }
  return [...original.filter(k => !Number.isFinite(k.frame) || k.frame < start || k.frame > end),
    ...generated].sort((a, b) => a.frame - b.frame) as CameraKey[];
}
