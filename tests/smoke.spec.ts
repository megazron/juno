// Smoke test: the built game loads, starts, every scripted demo plays with no page errors, and the sim keeps stepping.
// (SwiftShader rendering: this proves it works, not that it looks or feels right.) The CI runner draws slowly, so the
// game is driven in chunks with a draw after each; the powers showcases play their first 900 frames (every power's view
// code runs in them; the sim side of the whole demos is checked by tools/demo_check.ts).
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
async function open(page: Page, errors: string[]) {
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/?autostart=1&quality=low');
  await page.waitForFunction(() => (window as any).__juno?.ready === true);
}
async function play(page: Page, name: string, chunk: number, maxChunks: number, shot: boolean) {
  expect(await page.evaluate((n) => (window as any).__juno.demo(n), name)).toBe(true);
  for (let k = 0; k < maxChunks && !(await page.evaluate(() => (window as any).__juno.demoDone())); k++) {
    await page.evaluate((c) => (window as any).__juno.fastForward(c), chunk);
    if (shot && k === 1) await page.screenshot({ path: `test-results/smoke-${name}.png` });
  }
  console.log(name, JSON.stringify(await page.evaluate(() => (window as any).__juno.state())));
}
test('training yard loads and the combat demos play without errors', async ({ page }) => {
  test.setTimeout(900_000);
  const errors: string[] = []; await open(page, errors);
  const f0 = await page.evaluate(() => (window as any).__juno.sim.frame);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as any).__juno.sim.frame)).toBeGreaterThan(f0); // the real loop runs
  for (const name of ['brawn', 'rethread', 'defend', 'rush', 'parkour']) {
    await play(page, name, 120, 60, true);
    expect(await page.evaluate(() => (window as any).__juno.demoDone())).toBe(true);
  }
  expect(errors).toEqual([]);
});
test('every form\'s powers draw without errors', async ({ page }) => {
  test.setTimeout(900_000);
  const errors: string[] = []; await open(page, errors);
  for (const name of ['show_human', 'show_brawn', 'show_onetwo', 'show_rush', 'show_uturn', 'show_hangtime', 'show_airmail', 'mix']) await play(page, name, 150, 6, name === 'mix');
  expect(errors).toEqual([]);
});
// (test cheats) the jumps land where they say, in the browser, through the same code as play, with no page errors; the
// typed word opens the menu on the title; a test session writes only its own save keys
test('cheat jumps land on their checkpoints without errors', async ({ page }) => {
  test.setTimeout(900_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  for (const [lv, at] of [['1-1', 'boss:alpha:2'], ['1-2', 'trial:ixa'], ['1-2', 'cut:brack_intro'], ['1-3', 'boss:corr:3'], ['T-8', 'puzzle2'], ['1-3', 'results']]) {
    await page.goto(`/?story=${lv}&cheat=WEAVER&at=${encodeURIComponent(at)}&autostart=1&quality=low&god=1`);
    await page.waitForFunction(() => (window as any).__juno?.jumped, null, { timeout: 240_000 });
    const j = await page.evaluate(() => (window as any).__juno.jumped);
    console.log(lv, at, JSON.stringify(j), JSON.stringify(await page.evaluate(() => (window as any).__juno.story())));
    expect(j.frames).toBeGreaterThanOrEqual(0);
    await page.evaluate(() => (window as any).__juno.fastForward(120));
    expect(await page.evaluate(() => (window as any).__juno.cheat().prefix)).toBe('juno.cheat.');
  }
  await page.goto('/?quality=low');
  await page.waitForFunction(() => (window as any).__juno?.ready === true);
  await page.keyboard.type('weaver', { delay: 60 });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as any).__juno.cheat().menu)).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('juno.knots'))).toBeNull();
  expect(errors).toEqual([]);
});
