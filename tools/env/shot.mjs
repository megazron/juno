// Headless SwiftShader screenshots of each level for layout and composition (NOT for judging looks; colours differ
// from the GPU). One Chromium, closed at the end. Run through ~/bin/heavy:
//   node tools/env/shot.mjs OUTDIR [levels,comma] [extra query] [port]
import { chromium } from '@playwright/test';
const [out, lv = 'kilnworks,ferry,lantern,saltflats', extra = '', port = '4797'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.SHELL_CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[console]', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 400)));
  for (const level of lv.split(',')) {
    await page.goto(`http://127.0.0.1:${port}/?level=${level}&autostart=1&enemies=0&${extra}`);
    await page.waitForFunction(() => !!(window.__juno && window.__juno.ready), null, { timeout: 120000 });
    await page.waitForFunction(() => !!window.__juno.artReady, null, { timeout: 240000 }).catch(() => console.log('artReady timeout'));
    await page.waitForTimeout(6000);
    const views = [[Math.PI, 0.34, 'a'], [0, 0.2, 'b'], [Math.PI / 2, 0.05, 'c'], [-Math.PI / 2, 0.05, 'd']];
    for (const [yaw, pitch, tag] of views) {
      await page.evaluate(([y, p]) => { window.__juno.cam.yaw = y; window.__juno.cam.pitch = p; }, [yaw, pitch]);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${out}/${level}_${tag}.png` });
    }
    const perf = await page.evaluate(() => window.__juno.perf());
    console.log(level, JSON.stringify(perf));
  }
} finally { await browser.close(); }
