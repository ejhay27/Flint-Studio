import {test, expect} from '@playwright/test';
import {build} from 'esbuild';

// Browser executes the actual Canvas2D implementation, not a mocked raster.
const bundle = await build({entryPoints: ['src/masking.ts'], bundle: true, format: 'esm', write: false});
const source = Buffer.from(bundle.outputFiles[0].text).toString('base64');
const brushBundle = await build({entryPoints: ['src/brushMask.ts'], bundle: true, format: 'esm', write: false});
const brushSource = Buffer.from(brushBundle.outputFiles[0].text).toString('base64');

test('brush pixels: ordered erase/restore, softness, refinement, composition, alpha and scaled resolution', async ({page}, info) => {
  const result = await page.evaluate(async ({source, brushSource}) => {
    const {rasterizeMasks, applyMaskCanvas, createMask, cloneMask, resetMask} = await import('data:text/javascript;base64,' + source);
    const {createBrushMask, normalizeBrush} = await import('data:text/javascript;base64,' + brushSource);
    const make = () => createBrushMask(128, 96);
    const stroke = (mode = 'erase', size = 40, hardness = 1, points = [{x: 64, y: 48}]) => ({mode, size, hardness, points});
    const raster = (masks: any[], scale = 1, frame = 0) => {
      const c = rasterizeMasks(masks, {width: 128, height: 96, scale, frame});
      if (!c) throw Error('Expected mask canvas');
      const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      return {w: c.width, h: c.height, data: Array.from(data) as number[],
        at: (x: number, y: number) => data[(Math.floor(y * c.height / 96) * c.width + Math.floor(x * c.width / 128)) * 4 + 3]};
    };
    const m = make();
    const full = raster([m]);
    m.brush.strokes.push(stroke());
    const hole = raster([m]);
    m.brush.strokes.push(stroke('restore', 12));
    const restored = raster([m]);
    m.brush.strokes.reverse();
    const reversed = raster([m]);
    m.brush.strokes = [stroke('erase', 40, .25)];
    const soft = raster([m]);
    const dense = make(), sparse = make();
    sparse.brush.strokes = [stroke('erase', 32, .25, [{x: 20, y: 48}, {x: 100, y: 48}])];
    dense.brush.strokes = [stroke('erase', 32, .25, Array.from({length: 81}, (_, i) => ({x: 20 + i, y: 48})))];
    const sparsePixels = raster([sparse]), densePixels = raster([dense]);
    const refinement = make(); refinement.brush.strokes = [stroke()];
    refinement.expansion = 5; const grow = raster([refinement]);
    refinement.expansion = -5; const shrink = raster([refinement]);
    refinement.expansion = 0; refinement.featherX = 12;
    const feather = raster([refinement]);
    refinement.featherX = 0; refinement.featherY = 12;
    const featherY = raster([refinement]);
    const reference = make();
    reference.brush.strokes = [stroke('erase', 40, .2), stroke('restore', 16, .5, [{x: 51, y: 40}])];
    const unrefined = raster([reference]);
    const morphologyErrors = [3, -3].map(expansion => {
      reference.expansion = expansion;
      const actual = raster([reference]);
      let error = 0;
      for (let y = 0; y < 96; y++) for (let x = 0; x < 128; x++) {
        let expected = expansion > 0 ? 0 : 255;
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
          const xx = Math.max(0, Math.min(127, x + dx)), yy = Math.max(0, Math.min(95, y + dy));
          const a = unrefined.data[(yy * 128 + xx) * 4 + 3];
          expected = expansion > 0 ? Math.max(expected, a) : Math.min(expected, a);
        }
        error = Math.max(error, Math.abs(actual.data[(y * 128 + x) * 4 + 3] - expected));
      }
      return error;
    });
    m.brush.strokes = [stroke()]; m.inverted = true; m.opacity = .5;
    const inverted = raster([m]);
    m.inverted = false; m.opacity = 1;
    const sourceCanvas = document.createElement('canvas'); sourceCanvas.width = 128; sourceCanvas.height = 96;
    const ctx = sourceCanvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(90,160,220,0.5)'; ctx.fillRect(0, 0, 128, 96);
    applyMaskCanvas(sourceCanvas, rasterizeMasks([m], {width: 128, height: 96, scale: 1, frame: 0}));
    const applied = ctx.getImageData(0, 0, 128, 96).data;
    const outside = make(); outside.brush.strokes = [stroke('erase', 20, 1, [{x: -500, y: -500}])];
    const outsidePixels = raster([outside]);
    outside.brush.strokes = [stroke('erase', 30, 1, [{x: 0, y: 0}])];
    const corner = raster([outside]);
    const preview = raster([m], .5), quarter = raster([m], .25), repeat = raster([m], 1, 500);
    const saved = make(); saved.brush = normalizeBrush(JSON.parse(JSON.stringify(m.brush)));
    const roundTrip = raster([saved]);
    const transformed = cloneMask(m); transformed.x = 50; transformed.y = -20; transformed.rotation = 70; transformed.scale = 3;
    const noTracking = raster([transformed]);
    const blank = make(); blank.brush.base = 0; blank.brush.strokes = [stroke('restore')];
    const blankRaster = raster([blank]);
    const a = make(), b = make(); b.brush.base = 0; b.brush.strokes = [stroke('restore')];
    const combinations: Record<string, [number, number]> = {};
    for (const mode of ['add', 'subtract', 'intersect', 'exclude', 'difference']) {
      b.mode = mode; const r = raster([a, b]); combinations[mode] = [r.at(64, 48), r.at(5, 5)];
    }
    const reset = raster([resetMask(m, 128, 96)]);
    // Legacy paths: independently asserted original coordinates and known Canvas2D semantics.
    const path = createMask('rectangle', 128, 96);
    const originalPoints = path.points.map((p: any) => [p.x, p.y]);
    const legacy = raster([path]);
    const ellipse = raster([createMask('ellipse', 128, 96)]);
    const pathBrush = make(); pathBrush.mode = 'intersect'; pathBrush.brush.strokes = [stroke()];
    const mixed = raster([path, pathBrush]);
    return {
      full: [full.at(0, 0), full.at(127, 95)], hole: [hole.at(64, 48), hole.at(5, 5)],
      restore: [restored.at(64, 48), restored.at(75, 48)], reversed: reversed.at(64, 48),
      soft: [soft.at(64, 48), soft.at(76, 48), soft.at(90, 48)],
      samplingError: Math.max(...sparsePixels.data.map((v, i) => Math.abs(v - densePixels.data[i]))),
      capsule: [sparsePixels.at(60, 48), sparsePixels.at(10, 48), sparsePixels.at(2, 48)],
      grow: grow.at(47, 48), shrink: shrink.at(42, 48),
      morphologyErrors,
      feather: [feather.at(44, 48), feather.at(64, 28)], featherY: [featherY.at(44, 48), featherY.at(64, 28)],
      inverted: [inverted.at(64, 48), inverted.at(5, 5)],
      applied: [applied[(48 * 128 + 64) * 4 + 3], applied[(5 * 128 + 5) * 4 + 3]],
      outsideSame: outsidePixels.data.every((v, i) => v === full.data[i]),
      corner: [corner.at(0, 0), corner.at(25, 25)],
      scaled: [preview.w, preview.h, quarter.w, quarter.h, preview.at(64, 48), preview.at(40, 48), preview.at(52, 48), quarter.at(64, 48), quarter.at(40, 48), quarter.at(52, 48)],
      deterministic: repeat.data.every((v, i) => v === hole.data[i]),
      savedSame: roundTrip.data.every((v, i) => v === hole.data[i]),
      noTracking: noTracking.data.every((v, i) => v === hole.data[i]),
      blank: [blankRaster.at(64, 48), blankRaster.at(5, 5)],
      combinations, resetFull: reset.data.every((v, i) => v === full.data[i]),
      originalPoints, legacy: [legacy.at(64, 48), legacy.at(5, 5)],
      ellipse: [ellipse.at(64, 48), ellipse.at(5, 5)], mixed: [mixed.at(64, 48), mixed.at(45, 32), mixed.at(5, 5)],
    };
  }, {source, brushSource});
  await info.attach('brush-raster-contracts', {body: JSON.stringify(result, null, 2), contentType: 'application/json'});
  expect(result.full).toEqual([255, 255]); expect(result.hole).toEqual([0, 255]);
  expect(result.restore).toEqual([255, 0]); expect(result.reversed).toBe(0);
  expect(result.soft[0]).toBe(0); expect(result.soft[1]).toBeGreaterThan(100); expect(result.soft[1]).toBeLessThan(200); expect(result.soft[2]).toBe(255);
  expect(result.samplingError).toBe(0);
  expect(result.capsule[0]).toBe(0); expect(result.capsule[1]).toBeGreaterThan(0); expect(result.capsule[1]).toBeLessThan(255); expect(result.capsule[2]).toBe(255);
  expect(result.grow).toBe(255); expect(result.shrink).toBe(0);
  expect(result.morphologyErrors).toEqual([0, 0]);
  for (const value of [...result.feather, ...result.featherY]) {expect(value).toBeGreaterThan(0); expect(value).toBeLessThan(255);}
  expect(result.feather[0]).not.toBe(result.featherY[0]);
  expect(result.inverted[0]).toBeGreaterThanOrEqual(127); expect(result.inverted[0]).toBeLessThanOrEqual(128); expect(result.inverted[1]).toBe(0);
  expect(result.applied).toEqual([0, 128]);
  expect(result.outsideSame).toBe(true); expect(result.corner).toEqual([0, 255]);
  expect(result.scaled).toEqual([64, 48, 32, 24, 0, 255, 0, 0, 255, 0]);
  for (const key of ['deterministic', 'savedSame', 'noTracking', 'resetFull'] as const) expect(result[key], key).toBe(true);
  expect(result.blank).toEqual([255, 0]);
  expect(result.combinations).toEqual({add: [255, 255], subtract: [0, 255], intersect: [255, 0], exclude: [0, 255], difference: [0, 255]});
  expect(result.originalPoints).toEqual([[35.84, 24], [92.16, 24], [92.16, 72], [35.84, 72]]);
  expect(result.legacy).toEqual([255, 0]); expect(result.ellipse).toEqual([255, 0]);
  expect(result.mixed).toEqual([0, 255, 0]);
});
