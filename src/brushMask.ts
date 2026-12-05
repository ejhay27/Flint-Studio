import { createMask, type Mask } from './masking';

export type BrushStroke = {
  mode: 'erase' | 'restore';
  /** Diameter in composition pixels. */
  size: number;
  hardness: number;
  points: { x: number; y: number }[];
};
export type BrushMask = { base: 0 | 1; strokes: BrushStroke[] };

export const BRUSH_LIMITS = {
  strokes: 512, pointsPerStroke: 8192, totalPoints: 65536,
  coordinate: 65536, size: 8192,
} as const;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Import only known, bounded plain data; invalid strokes/points are discarded. */
export function normalizeBrush(value: unknown): BrushMask | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Record<string, unknown>;
  if ((raw.base !== 0 && raw.base !== 1) || !Array.isArray(raw.strokes)) return undefined;
  const strokes: BrushStroke[] = [];
  let budget = BRUSH_LIMITS.totalPoints as number;
  for (const item of raw.strokes.slice(0, BRUSH_LIMITS.strokes)) {
    if (!budget) break;
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    if ((s.mode !== 'erase' && s.mode !== 'restore') || !finite(s.size) || !finite(s.hardness) || !Array.isArray(s.points)) continue;
    const points: BrushStroke['points'] = [];
    for (const p of s.points.slice(0, Math.min(BRUSH_LIMITS.pointsPerStroke, budget))) {
      if (!p || typeof p !== 'object' || !finite(p.x) || !finite(p.y)) continue;
      points.push({ x: clamp(p.x, -BRUSH_LIMITS.coordinate, BRUSH_LIMITS.coordinate), y: clamp(p.y, -BRUSH_LIMITS.coordinate, BRUSH_LIMITS.coordinate) });
    }
    if (!points.length) continue;
    budget -= points.length;
    strokes.push({ mode: s.mode, size: clamp(s.size, 1, BRUSH_LIMITS.size), hardness: clamp(s.hardness, 0, 1), points });
  }
  return { base: raw.base, strokes };
}

/** Composition-space mask; strokes do not follow layer transforms or tracking. */
export function createBrushMask(width: number, height: number): Mask {
  const mask = createMask('rectangle', width, height);
  return {
    ...mask, name: 'Brush mask',
    points: [[0, 0], [width, 0], [width, height], [0, height]].map(([x, y]) => ({ x, y, ix: 0, iy: 0, ox: 0, oy: 0 })),
    brush: { base: 1, strokes: [] },
  };
}

/** Rasterize union coverage once per stroke, so softness is independent of input sampling density. */
export function rasterizeBrush(
  ctx: CanvasRenderingContext2D, brush: BrushMask, width: number, height: number, expansion: number,
) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const sx = w / width, sy = h / height;
  const pixel = 1 / Math.min(sx, sy);
  let alpha: Float32Array = new Float32Array(w * h).fill(brush.base);
  const coverage = new Float32Array(w * h);
  for (const stroke of brush.strokes) {
    coverage.fill(0);
    let left = w, top = h, right = -1, bottom = -1;
    const radius = stroke.size / 2;
    const pad = radius + pixel / 2;
    for (let i = 0; i < stroke.points.length; i++) {
      const a = stroke.points[Math.max(0, i - 1)], b = stroke.points[i];
      const dx = b.x - a.x, dy = b.y - a.y, length2 = dx * dx + dy * dy;
      const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - pad) * sx));
      const x1 = Math.min(w - 1, Math.ceil((Math.max(a.x, b.x) + pad) * sx));
      const y0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - pad) * sy));
      const y1 = Math.min(h - 1, Math.ceil((Math.max(a.y, b.y) + pad) * sy));
      left = Math.min(left, x0); right = Math.max(right, x1);
      top = Math.min(top, y0); bottom = Math.max(bottom, y1);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = (x + 0.5) / sx - a.x, py = (y + 0.5) / sy - a.y;
        const t = length2 ? clamp((px * dx + py * dy) / length2, 0, 1) : 0;
        const distance = Math.hypot(px - t * dx, py - t * dy);
        const edge = clamp((radius - distance) / pixel + 0.5, 0, 1);
        const soft = stroke.hardness < 1 ? clamp((radius - distance) / (radius * (1 - stroke.hardness)), 0, 1) : 1;
        const at = y * w + x;
        coverage[at] = Math.max(coverage[at], Math.min(edge, soft));
      }
    }
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
      const i = y * w + x;
      const c = coverage[i];
      alpha[i] = stroke.mode === 'erase' ? alpha[i] * (1 - c) : alpha[i] + (1 - alpha[i]) * c;
    }
  }
  // Separable max/min morphology expands/contracts the final retained alpha, including holes.
  if (Number.isFinite(expansion) && expansion !== 0) {
    alpha = refine(alpha, w, h, Math.min(w, Math.round(Math.abs(expansion) * sx)), true, expansion > 0);
    alpha = refine(alpha, w, h, Math.min(h, Math.round(Math.abs(expansion) * sy)), false, expansion > 0);
  }
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < alpha.length; i++) {
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = Math.round(alpha[i] * 255);
  }
  ctx.putImageData(img, 0, 0);
}

/** Sliding extrema: bounded linear work even with a large refinement radius. */
function refine(src: Float32Array, w: number, h: number, radius: number, horizontal: boolean, grow: boolean): Float32Array {
  if (!radius) return src;
  const out = new Float32Array(src.length);
  const len = horizontal ? w : h, lines = horizontal ? h : w;
  const queue = new Int32Array(len);
  for (let line = 0; line < lines; line++) {
    const at = (i: number) => horizontal ? line * w + i : i * w + line;
    let start = 0, end = 0, next = 0;
    for (let i = 0; i < len; i++) {
      while (next <= Math.min(len - 1, i + radius)) {
        while (end > start && (grow ? src[at(queue[end - 1])] <= src[at(next)] : src[at(queue[end - 1])] >= src[at(next)])) end--;
        queue[end++] = next++;
      }
      while (start < end && queue[start] < i - radius) start++;
      out[at(i)] = src[at(queue[start])];
    }
  }
  return out;
}
