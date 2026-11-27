// Headless SwiftShader framing check of a story level's cutscenes: one screenshot in the middle of every shot (layout
// and framing only, NOT looks). One Chromium, closed at the end; serves DIST on PORT (python http.server, stopped by PID).
//   DIST=~/juno-cap/dist_story ~/bin/heavy node tools/cut_shots.mjs OUTDIR 1-1 [max shots]
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
const [out, level = '1-1', maxShots = '40'] = process.argv.slice(2);
const port = process.env.PORT || '4798';
const srv = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1', '--directory', process.env.DIST], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const browser = await chromium.launch({ executablePath: process.env.SHELL_CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text().slice(0, 200)); });
  await page.goto(`http://127.0.0.1:${port}/?story=${level}&bot=1&autostart=1&quality=mobile&snapcam=1`);
  await page.waitForFunction(() => !!(window.__juno && window.__juno.ready), null, { timeout: 120000 });
  await page.waitForFunction(() => !!window.__juno.artReady, null, { timeout: 300000 }).catch(() => console.log('artReady timeout'));
  await page.waitForTimeout(4000);
  const seen = new Set(); let n = 0, guard = 0;
  while (n < Number(maxShots) && guard++ < 4000) {
    const st = await page.evaluate(() => window.__juno.story());
    if (st.done) break;
    if (st.cut) {
      const key = `${st.cut}:${st.shot}`;
      if (!seen.has(key) && st.shotF >= Math.floor(st.shotLen * 0.55)) {
        seen.add(key); await page.evaluate(() => window.__juno.fastForward(1)); await page.waitForTimeout(250);
        await page.screenshot({ path: `${out}/${level}_${String(n).padStart(2, '0')}_${st.cut}_${st.shot}.jpg`, quality: 70 }); n++;
        console.log(key);
        await page.evaluate(() => window.__juno.fastForward(30));
      } else await page.evaluate((k) => window.__juno.fastForward(k), seen.has(key) ? 20 : Math.max(1, Math.min(20, Math.floor(st.shotLen * 0.55) - st.shotF)));
    } else await page.evaluate(() => window.__juno.fastForward(120));
  }
} finally { await browser.close(); srv.kill(); }
