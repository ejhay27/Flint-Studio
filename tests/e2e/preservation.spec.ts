import { test, expect, type Page } from '@playwright/test';
import { sceneMaskGlow, encodeScene } from './scenes';

// Focused contracts from the Phase 4A control inventory, not exhaustive pixel parity.
async function boot(page: Page, scene?: unknown) {
  await page.goto(scene ? `/?project=${encodeScene(scene)}` : '/');
  if(!scene){await page.getByRole('button',{name:'New project',exact:true}).click();await page.getByRole('button',{name:'Create project',exact:true}).click()}
  await expect(page.locator('canvas.spatial-live')).toBeVisible();
}

async function saved(page: Page) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const stream = await (await pending).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString());
}

test('adding text, undo and redo preserve the editing entry path', async ({ page }) => {
  await boot(page);
  await page.getByTitle('Add element', { exact: true }).click();
  await page.locator('.add-popover').getByRole('button', { name: 'Text', exact: true }).click();
  await expect(page.locator('.clip-block')).toHaveCount(1);
  await expect(page.locator('.right-panel textarea')).toBeVisible();
  await page.getByTitle('Undo', { exact: true }).click();
  await expect(page.locator('.clip-block')).toHaveCount(0);
  await page.getByTitle('Redo', { exact: true }).click();
  await expect(page.locator('.clip-block')).toHaveCount(1);
  expect((await saved(page)).layers[0].kind).toBe('text');
});

test('frame stepping, selection, duration trim, transform keys and split stay wired', async ({ page }) => {
  await boot(page, sceneMaskGlow);
  await page.locator('.track-name').first().click();
  await page.getByTitle('Next frame', { exact: true }).click();
  await expect(page.locator('.time-readout')).toContainText('00:00:01');
  await page.getByRole('button', { name: 'Add keyframe at playhead', exact: true }).click();
  await page.locator('.right-panel').getByLabel('Duration', { exact: true }).fill('90');
  let data = await saved(page);
  expect(data.layers[0].duration).toBe(90);
  expect(data.layers[0].keys[0].frame).toBe(1);
  await page.getByTitle('Split at playhead', { exact: true }).click();
  await expect(page.locator('.clip-block')).toHaveCount(2);
  data = await saved(page);
  expect(data.layers.map((l: any) => [l.start, l.duration])).toEqual([[0, 1], [1, 89]]);
  await page.getByTitle('Undo', { exact: true }).click();
  await expect(page.locator('.clip-block')).toHaveCount(1);
});

test('version 1 save/open retains masks, effects, keys, nested and transition metadata', async ({ page }) => {
  const scene = {
    ...sceneMaskGlow,
    layers: [{
      ...sceneMaskGlow.layers[0],
      keys: [{ frame: 2, x: 960, y: 540, z: 0, scale: 1, rotation: 0, rotationX: 0, rotationY: 0, opacity: 1 }],
      compLayers: [{ ...sceneMaskGlow.layers[0], id: 'nested' }],
      cornerPin: { enabled: true, tl: { x: 0, y: 0 }, tr: { x: 1920, y: 0 }, bl: { x: 0, y: 1080 }, br: { x: 1920, y: 1080 }, keys: [] },
      audioKeys: [{ frame: 3, volume: 0.5, pan: 0 }],
    }],
    transitions: [{ id: 'boundary', type: 'crossfade', from: 'plate', to: 'nested', start: 0, duration: 10, intensity: 1, enabled: true, keys: [] }],
  };
  // v1 accepts legacy masks and supplies these defaults recursively on open.
  for (const layer of [scene.layers[0], ...scene.layers[0].compLayers])
    layer.masks = layer.masks.map(mask => ({ ...mask, featherX: 0, featherY: 0, type: 'alpha' }));
  await boot(page, scene);
  const before = await saved(page);
  expect(before.format).toBe('flint');
  expect(before.version).toBe(1);
  await page.locator('#projectOpen').setInputFiles({
    name: 'preservation.flint', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(before)),
  });
  await expect(page.locator('.library-notice')).toHaveText('Project opened');
  const after = await saved(page);
  for (const field of ['effects', 'keys', 'compLayers', 'cornerPin', 'audioKeys'])
    expect(after.layers[0][field]).toEqual(before.layers[0][field]);
  expect(after.layers[0].masks[0]).toMatchObject(before.layers[0].masks[0]);
  expect(after.transitions).toEqual(before.transitions);
});

test('effects, masks, nested editing and diagnostics remain reachable', async ({ page }) => {
  await boot(page, sceneMaskGlow);
  await page.locator('.track-name').first().click();
  await expect(page.locator('.effect-add-select')).toBeVisible();
  await page.locator('.effect-add-select').selectOption('gaussian-blur');
  expect((await saved(page)).layers[0].effects).toHaveLength(2);
  await page.getByRole('button', { name: 'm1 alpha', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Key path at playhead', exact: true })).toBeVisible();
  await page.keyboard.press('Control+Shift+D');
  await expect(page.locator('.diag-panel')).toBeVisible();
  await page.keyboard.press('Control+Shift+D');
  await expect(page.locator('.diag-panel')).toHaveCount(0);
  await page.getByRole('button', { name: 'Make pre-comp', exact: true }).click();
  await page.getByRole('button', { name: 'Edit contents', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Parent comp', exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Parent comp', exact: false }).click();
  expect((await saved(page)).layers[0].kind).toBe('comp');
});

test('export settings open idle, retain settings and never advertise idle cancellation', async ({ page }) => {
  await boot(page, sceneMaskGlow);
  const before = await page.locator('.time-readout').innerText();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(page.getByRole('button', { name: /Offline render/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: /Compatibility recording/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Cancel export', exact: true })).toHaveCount(0);
  await page.locator('.render-settings').getByLabel('Width', { exact: true }).fill('1280');
  await page.getByRole('button', { name: 'Close export', exact: true }).click();
  await expect(page.locator('.export-modal')).toHaveCount(0);
  await expect(page.locator('.time-readout')).toHaveText(before);
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(page.locator('.render-settings').getByLabel('Width', { exact: true })).toHaveValue('1280');
});

test('offline busy/cancel state survives readback and restores the nonzero playhead', async ({ page }) => {
  await boot(page, sceneMaskGlow);
  await page.getByTitle('Next frame', { exact: true }).click();
  const before = await page.locator('.time-readout').innerText();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.locator('.render-settings select').first().selectOption('720p');
  await page.getByRole('button', { name: /Offline render/ }).click();
  const cancel = page.getByRole('button', { name: 'Cancel export', exact: true });
  await expect(cancel).toBeVisible();
  await expect(page.getByRole('button', { name: /Offline render/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /Compatibility recording/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /Current frame PNG/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Close export', exact: true })).toBeDisabled();
  await expect(page.locator('.render-settings').getByLabel('Width', { exact: true })).toBeDisabled();
  await cancel.click();
  await expect(cancel).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Offline render/ })).toBeEnabled();
  await expect(page.locator('.time-readout')).toHaveText(before);
  await expect(page.locator('.export-modal')).toBeVisible();
});

test('unsupported offline encoding returns to idle without closing settings', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'VideoEncoder', { value: undefined, configurable: true }));
  await boot(page);
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: /Offline render/ }).click();
  await expect(page.locator('.toast')).toContainText('Offline render needs WebCodecs');
  await expect(page.getByRole('button', { name: /Offline render/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Cancel export', exact: true })).toHaveCount(0);
  await expect(page.locator('.export-modal')).toBeVisible();
});

test('compatibility recording returns idle after a real one-frame download', async ({ page }) => {
  await boot(page);
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.locator('.render-settings').getByLabel('End', { exact: true }).fill('0');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Compatibility recording/ }).click();
  expect((await download).suggestedFilename()).toMatch(/\.webm$/);
  await expect(page.getByRole('button', { name: /Compatibility recording/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: /Offline render/ })).toBeEnabled();
  await expect(page.locator('.export-modal')).toBeVisible();
});

