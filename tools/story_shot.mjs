// Headless SwiftShader check of a story level (layout, errors, beats; NOT looks). One Chromium, closed at the end.
// Serves DIST itself on PORT (python http.server, stopped by PID). Run through ~/bin/heavy:
//   DIST=~/juno-cap/dist_story node tools/story_shot.mjs OUTDIR 1-1 [frames between shots] [shots]
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
const [out, level = '1-1', step = '600', shots = '10'] = process.argv.slice(2);
const port = process.env.PORT || '4799';
const srv = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1', '--directory', process.env.DIST], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const browser = await chromium.launch({ executablePath: process.env.SHELL_CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 400)));
  await page.goto(`http://127.0.0.1:${port}/?story=${level}&bot=1&autostart=1&quality=mobile`);
  await page.waitForFunction(() => !!(window.__juno && window.__juno.ready), null, { timeout: 120000 });
  await page.waitForFunction(() => !!window.__juno.artReady, null, { timeout: 240000 }).catch(() => console.log('artReady timeout'));
  for (let i = 0; i < Number(shots); i++) {
    await page.evaluate((n) => window.__juno.fastForward(n), Number(step));
    await page.waitForTimeout(400);
    const st = await page.evaluate(() => ({ ...window.__juno.story(), perf: window.__juno.perf() }));
    console.log(i, JSON.stringify(st));
    await page.screenshot({ path: `${out}/${level}_${String(i).padStart(2, '0')}.png` });
    if (st.done) break;
  }
} finally { await browser.close(); srv.kill(); }
