// Headless SwiftShader sheets of the face rig: every model's head at rest, blinking, brows up, brows knit, jaw open
// (shape only, NOT looks). One Chromium, closed at the end; serves DIST on PORT (python http.server, stopped by PID).
//   DIST=~/juno-cap/dist_story ~/bin/heavy node tools/face_shots.mjs OUTDIR [name ...]
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
const [out, ...want] = process.argv.slice(2);
const port = process.env.PORT || '4798';
const srv = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1', '--directory', process.env.DIST], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const browser = await chromium.launch({ executablePath: process.env.SHELL_CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const POSES = [['rest', 0, 0, 0], ['blink', 0, 0, 1], ['half', 0.15, 0.6, 0.5], ['up', 0, 1, 0], ['knit', 0, -1, 0], ['talk', 0.45, 0.3, 0], ['open', 1, 0, 0], ['side', 0.6, -1, 0], ['ee', 0.25, 0, 0, 1, 0], ['oo', 0.3, 0, 0, -1, 0], ['ss', 0.05, 0, 0, 0.6, 1]];
try {
  const page = await browser.newPage({ viewport: { width: 300, height: 340 } });
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${port}/face.html?quality=mobile`);
  await page.waitForFunction(() => !!(window.__face && window.__face.ready), null, { timeout: 180000 });
  const names = want.length ? want : await page.evaluate(() => window.__face.names);
  for (const n of names) {
    const has = await page.evaluate((n) => window.__face.show(n), n).catch((e) => { console.log('[fail]', n, String(e).slice(0, 200)); return null; });
    if (has === null) continue;
    console.log(n, has ? 'face rig' : 'no face rig');
    for (const [k, jaw, brow, lids, wide = 0, lip = 0] of has ? POSES : POSES.slice(0, 1)) {
      await page.evaluate(([j, b, l, y, w, p]) => { window.__face.yaw(y); window.__face.set(j, b, l, w, p); }, [jaw, brow, lids, k === 'side' ? 70 : 18, wide, lip]);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${out}/${n}_${k}.jpg`, quality: 80 });
    }
  }
} finally { await browser.close(); srv.kill(); }
