import { test, expect, type Page } from '@playwright/test';
import { build } from 'esbuild';

// Exercise the real compositor/shaders independently of the editor's item builder.
// The normal production-preview server and Chromium/SwiftShader config still apply.
let harnessCode: string;
test.beforeAll(async () => {
const harness = await build({
  stdin: {
    contents: `export * as THREE from 'three'; export { FlintCompositor } from './src/compositor';`,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true, format: 'iife', globalName: 'RendererRegression',
  write: false, logLevel: 'silent',
});
harnessCode = harness.outputFiles[0].text;
});

async function setup(page: Page) {
  await page.route('**/renderer-regression', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><html><body></body></html>',
  }));
  await page.goto('/renderer-regression');
  await page.addScriptTag({ content: harnessCode });
}

test('linear render targets convert once to sRGB, retaining straight alpha in readback', async ({ page }) => {
  await setup(page);
  const result = await page.evaluate(() => {
    const { THREE: T, FlintCompositor } = (window as any).RendererRegression;
    const renderer = new T.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(64, 64);
    document.body.append(renderer.domElement);
    const comp = new FlintCompositor(renderer);
    const scene = new T.Scene();
    const background = new T.Color('#123456');
    scene.background = background;
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 10);
    camera.position.z = 5;
    const material = new T.MeshBasicMaterial({ color: '#ff0000', transparent: true, opacity: .5 });
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material);
    scene.add(mesh);
    const options = { scene, camera, width: 64, height: 64, background: null,
      items: [{ type: 'group', id: 'g', objects: [mesh] }] };
    comp.render(options);
    const pixel = () => Array.from(comp.readPixels().data.slice((32 * 64 + 32) * 4, (32 * 64 + 32) * 4 + 4));
    const halfRed = pixel();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(renderer.domElement, 0, 0);
    const visible = Array.from(ctx.getImageData(32, 32, 1, 1).data);
    material.color.set('#808080'); material.opacity = 1;
    comp.render(options);
    const grey = pixel();
    const restoredBackground = scene.background === background;
    comp.dispose();
    const disposedResult = comp.readPixels();
    mesh.geometry.dispose(); material.dispose(); renderer.dispose();
    return { halfRed, visible, grey, restoredBackground, disposedResult };
  });
  expect(result.halfRed[0]).toBeGreaterThanOrEqual(253);
  expect(result.halfRed.slice(1, 3)).toEqual([0, 0]);
  expect(result.halfRed[3]).toBeCloseTo(128, 0);
  result.visible.forEach((v, i) => expect(Math.abs(v - result.halfRed[i])).toBeLessThanOrEqual(2));
  result.grey.slice(0, 3).forEach(v => expect(Math.abs(v - 128)).toBeLessThanOrEqual(1));
  expect(result.grey[3]).toBe(255);
  expect(result.restoredBackground).toBe(true);
  expect(result.disposedResult).toBeNull();
});

test('source mask precedes blur without framebuffer feedback; final mask clips expanded alpha', async ({ page }) => {
  await setup(page);
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  const result = await page.evaluate(() => {
    const { THREE: T, FlintCompositor } = (window as any).RendererRegression;
    const renderer = new T.WebGLRenderer({ alpha: true });
    renderer.setSize(100, 100);
    const comp = new FlintCompositor(renderer), scene = new T.Scene();
    scene.background = new T.Color('#ff0000');
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 10); camera.position.z = 5;
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ color: '#ffffff' }));
    scene.add(mesh);
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 100;
    const ctx = canvas.getContext('2d')!; ctx.fillStyle = 'white'; ctx.fillRect(40, 20, 20, 60);
    const texture = new T.CanvasTexture(canvas);
    const effects = { count: 1, key: 'blur', types: [1, ...Array(15).fill(0)],
      params: Array.from({ length: 16 }, (_, i) => new T.Vector4(i === 0 ? .08 : 0, 1, 0, 0)),
      colors: Array.from({ length: 16 }, () => new T.Vector3()) };
    const render = (maskOrder: string) => {
      comp.render({ scene, camera, width: 100, height: 100, background: null, offscreen: true,
        items: [{ type: 'layer', id: 'plate', objects: [mesh], mask: { texture }, maskOrder, effects }] });
      const image = comp.readPixels();
      const at = (x: number, y: number) => Array.from(image.data.slice((y * 100 + x) * 4, (y * 100 + x) * 4 + 4));
      return { outside: at(36, 50), inside: at(50, 50), far: at(10, 50), targets: comp.stats.targets };
    };
    const before = render('before'), after = render('after');
    comp.dispose(); texture.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); renderer.dispose();
    return { before, after };
  });
  expect(result.before.outside[3]).toBeGreaterThan(0);
  expect(result.before.outside[3]).toBeLessThan(result.before.inside[3]);
  expect(result.after.outside[3]).toBe(0);
  expect(result.before.far[3]).toBe(0);
  expect(result.before.targets).toBe(6);
  expect(errors).toEqual([]);
});

test('each stack operation samples the preceding output, and an adjustment does not increase alpha', async ({ page }) => {
  await setup(page);
  const result = await page.evaluate(() => {
    const { THREE: T, FlintCompositor } = (window as any).RendererRegression;
    const renderer = new T.WebGLRenderer({ alpha: true }); renderer.setSize(32, 32);
    const comp = new FlintCompositor(renderer), scene = new T.Scene();
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 10); camera.position.z = 5;
    const material = new T.MeshBasicMaterial({ color: new T.Color().setRGB(.2, .2, .2), transparent: true, opacity: .5 });
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material); scene.add(mesh);
    const fx = (types: number[], params: number[][], key: string) => ({
      count: types.length, key, types: [...types, ...Array(16 - types.length).fill(0)],
      params: Array.from({ length: 16 }, (_, i) => new T.Vector4(...(params[i] || [0, 0, 0, 0]))),
      colors: Array.from({ length: 16 }, () => new T.Vector3()),
    });
    const render = (effects: unknown, adjustment = false) => {
      const items = [{ type: 'layer', id: 'l', objects: [mesh], effects: adjustment ? null : effects }];
      if (adjustment) items.push({ type: 'adjustment', id: 'a', effects } as any);
      comp.render({ scene, camera, width: 32, height: 32, background: null, offscreen: true, items });
      return Array.from(comp.readPixels().data.slice((16 * 32 + 16) * 4, (16 * 32 + 16) * 4 + 4));
    };
    // Invert .2 to .8, then blur the uniform image: it must stay .8, not revert to .2.
    const sequential = render(fx([14, 1], [[1, 0, 0, 0], [.02, 1, 0, 0]], 'invert-blur'));
    const adjustment = render(fx([14], [[1, 0, 0, 0]], 'invert'), true);
    const resources = renderer.info.memory.textures;
    for (let i = 0; i < 8; i++) render(fx([14], [[1, 0, 0, 0]], 'invert'), true);
    const stableResources = renderer.info.memory.textures === resources;
    comp.dispose();
    const disposedTextures = renderer.info.memory.textures;
    mesh.geometry.dispose(); material.dispose(); renderer.dispose();
    return { sequential, adjustment, stableResources, disposedTextures };
  });
  const srgb = Math.round((1.055 * Math.pow(.8, 1 / 2.4) - .055) * 255);
  for (const p of [result.sequential, result.adjustment]) {
    p.slice(0, 3).forEach(v => expect(Math.abs(v - srgb)).toBeLessThanOrEqual(2));
    expect(Math.abs(p[3] - 128)).toBeLessThanOrEqual(1);
  }
  expect(result.stableResources).toBe(true);
  expect(result.disposedTextures).toBe(0);
});

test('a spatial group uses depth, not object or timeline submission order', async ({ page }) => {
  await setup(page);
  const result = await page.evaluate(() => {
    const { THREE: T, FlintCompositor } = (window as any).RendererRegression;
    const renderer = new T.WebGLRenderer({ alpha: true }); renderer.setSize(32, 32);
    const comp = new FlintCompositor(renderer), scene = new T.Scene();
    const camera = new T.PerspectiveCamera(45, 1, .1, 10); camera.position.z = 5;
    const near = new T.Mesh(new T.PlaneGeometry(4, 4), new T.MeshBasicMaterial({ color: '#ffffff' }));
    const far = new T.Mesh(new T.PlaneGeometry(4, 4), new T.MeshBasicMaterial({ color: '#0080ff' }));
    near.position.z = .5; far.position.z = -.5; scene.add(near, far);
    const render = (objects: unknown[]) => {
      comp.render({ scene, camera, width: 32, height: 32, background: '#000000', offscreen: true,
        items: [{ type: 'group', id: 'g', objects }] });
      return Array.from(comp.readPixels().data.slice((16 * 32 + 16) * 4, (16 * 32 + 16) * 4 + 4));
    };
    const a = render([near, far]), b = render([far, near]);
    near.position.z = -1;
    const movedBehind = render([near, far]);
    comp.dispose();
    for (const m of [near, far]) { m.geometry.dispose(); m.material.dispose(); }
    renderer.dispose();
    return { a, b, movedBehind };
  });
  expect(result.a).toEqual([255, 255, 255, 255]);
  expect(result.b).toEqual(result.a);
  expect(result.movedBehind).toEqual([0, 128, 255, 255]);
});

test('layer source-over, multiply, track matte and corner pin retain color and alpha', async ({ page }) => {
  await setup(page);
  const result = await page.evaluate(() => {
    const { THREE: T, FlintCompositor } = (window as any).RendererRegression;
    const renderer = new T.WebGLRenderer({ alpha: true }); renderer.setSize(32, 32);
    const comp = new FlintCompositor(renderer), scene = new T.Scene();
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 10); camera.position.z = 5;
    const make = (color: string) => {
      const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({
        color, transparent: true, opacity: .5,
      }));
      scene.add(mesh); return mesh;
    };
    const blue = make('#0000ff'), red = make('#ff0000');
    const render = (items: any[], background: string | null = null, x = 16) => {
      comp.render({ scene, camera, width: 32, height: 32, background, offscreen: true, items });
      return Array.from(comp.readPixels().data.slice((16 * 32 + x) * 4, (16 * 32 + x) * 4 + 4));
    };
    const bottom = { type: 'layer', id: 'blue', objects: [blue] };
    const top = { type: 'layer', id: 'red', objects: [red] };
    const over = render([bottom, top]);
    red.material.opacity = 1;
    const multiply = render([{ ...top, blend: 'multiply' }], '#808080');
    const matte = render([{ ...bottom, opacity: 0 }, { ...top, matte: { sourceId: 'blue', type: 'alpha' } }]);
    blue.material.opacity = 1;
    const pin = { tl: { x: 8, y: 8 }, tr: { x: 24, y: 8 }, br: { x: 24, y: 24 }, bl: { x: 8, y: 24 } };
    const outsidePin = render([bottom, { ...top, pin }], null, 2);
    const insidePin = render([bottom, { ...top, pin }]);
    comp.dispose();
    for (const m of [blue, red]) { m.geometry.dispose(); m.material.dispose(); }
    renderer.dispose();
    return { over, multiply, matte, outsidePin, insidePin };
  });
  const srgb = (v: number) => Math.round((1.055 * Math.pow(v, 1 / 2.4) - .055) * 255);
  [srgb(2 / 3), 0, srgb(1 / 3), 192].forEach((v, i) => expect(Math.abs(result.over[i] - v)).toBeLessThanOrEqual(2));
  expect(result.multiply).toEqual([128, 0, 0, 255]);
  expect(result.matte).toEqual([255, 0, 0, 128]);
  expect(result.outsidePin).toEqual([0, 0, 255, 255]);
  expect(result.insidePin).toEqual([255, 0, 0, 255]);
});
