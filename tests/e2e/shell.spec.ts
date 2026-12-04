import { test, expect } from '@playwright/test';
import { encodeScene, sceneMaskGlow } from './scenes';

const views = [
  { name: 'phone', width: 390, height: 844, layout: 'phone' },
  { name: 'tablet-portrait', width: 768, height: 1024, layout: 'tablet' },
  { name: 'tablet-landscape', width: 1024, height: 768, layout: 'tablet' },
  { name: 'laptop', width: 1366, height: 768, layout: 'desktop' },
];

for (const view of views) {
  test(`shell and existing actions remain reachable at ${view.width}x${view.height}`, async ({ page }) => {
    await page.setViewportSize(view);
    await page.goto(`/?project=${encodeScene(sceneMaskGlow)}`);
    await expect(page.locator('.app')).toHaveAttribute('data-layout', view.layout);
    await expect(page.locator('canvas.spatial-live')).toBeVisible();
    await expect(page.locator('.brand')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(view.width);
    const board = await page.locator('.preview-board').boundingBox();
    expect(board!.width / board!.height).toBeCloseTo(1920 / 1080, 1);

    const browser = page.getByRole('button', { name: 'Browser', exact: true });
    if (view.layout !== 'phone') await page.getByRole('button', { name: 'Close browser', exact: true }).click();
    await browser.click();
    await expect(page.locator('#browser-panel')).toBeVisible();
    for (const name of ['Project', 'Effects', 'Fonts', 'Transitions', 'Assets']) {
      await page.locator('.tabs').getByRole('button', { name, exact: true }).click();
      await expect(page.locator('.tabs').getByRole('button', { name, exact: true })).toHaveClass('active');
    }
    await page.getByRole('button', { name: 'Close browser', exact: true }).click();
    await page.locator('.track-name').first().click();
    if (view.layout !== 'desktop') await page.getByRole('button', { name: 'Inspector', exact: true }).click();
    await page.getByRole('button', { name: 'Add keyframe at playhead', exact: true }).click();
    await expect(page.locator('.effect-add-select')).toBeVisible();
    if (view.layout === 'phone') {
      await page.keyboard.press('Escape');
      await expect(page.locator('#inspector-panel')).toHaveCount(0);
    }
    await page.getByLabel('File actions', { exact: true }).click();
    const download = page.waitForEvent('download');
    await page.locator('.file-menu-items').getByRole('button', { name: 'Save', exact: true }).click();
    expect((await download).suggestedFilename()).toMatch(/\.flint$/);
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const modal = await page.locator('.export-modal').boundingBox();
    expect(modal!.height).toBeLessThanOrEqual(view.height - 30);
    await page.getByRole('button', { name: 'Close export', exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(view.width);
  });
}

test('phone drawer contains keyboard focus and Escape returns it to the opener', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button',{name:'New project',exact:true}).click();
  await page.getByRole('button',{name:'Create project',exact:true}).click();
  const browser = page.getByRole('button', { name: 'Browser', exact: true });
  await browser.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.timeline-panel')).toHaveAttribute('inert', '');
  const close = page.getByRole('button', { name: 'Close browser', exact: true });
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => document.getElementById('browser-panel')!.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(browser).toBeFocused();
  await expect(page.locator('.timeline-panel')).not.toHaveAttribute('inert', '');
  await expect(page.getByRole('dialog', { name: 'Browser', exact: true })).toHaveCount(0);
  await expect(page.locator('header')).not.toHaveAttribute('inert');
  await page.getByLabel('File actions', { exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.file-menu')).not.toHaveAttribute('open');
});

test('resize reconciles exclusive panels without losing the composition', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/?project=${encodeScene(sceneMaskGlow)}`);
  await expect(page.locator('#browser-panel')).toBeVisible();
  await expect(page.locator('#inspector-panel')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#browser-panel, #inspector-panel')).toHaveCount(0);
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(page.locator('#browser-panel')).toBeVisible();
  await expect(page.locator('#inspector-panel')).toHaveCount(0);
  await page.getByRole('button', { name: 'Inspector', exact: true }).click();
  await expect(page.locator('#browser-panel')).toHaveCount(0);
  await expect(page.locator('#inspector-panel')).toBeVisible();
  await expect(page.locator('.clip-block')).toHaveCount(1);
});

test('shared chrome focus, disabled and reduced-motion states are explicit', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button',{name:'New project',exact:true}).click();
  await page.getByRole('button',{name:'Create project',exact:true}).click();
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Redo', exact: true })).toBeDisabled();
  await page.keyboard.press('Tab');
  await page.getByRole('button', { name: 'Browser', exact: true }).focus();
  const styles = await page.getByRole('button', { name: 'Browser', exact: true }).evaluate(el => ({
    outline: getComputedStyle(el).outlineWidth,
    transition: getComputedStyle(el).transitionDuration,
  }));
  expect(styles.outline).toBe('2px');
  expect(styles.transition).toBe('0s');
});


test('transform keyframe targets fit their fields and use named icons', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/?project=${encodeScene(sceneMaskGlow)}`);
  await page.locator('.track-name').first().click();
  const key = page.getByRole('button', { name: 'Add X keyframe', exact: true });
  await expect(key.locator('svg')).toBeVisible();
  expect(await key.evaluate(el => getComputedStyle(el).transform)).toBe('none');
  const box = await key.boundingBox();
  const field = await key.locator('..').boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(field!.x + field!.width + 1);
  await key.click();
  await expect(page.locator('.clip-block .diamond')).toHaveCount(1);
});
