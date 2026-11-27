// Headless SwiftShader contact sheet of the transformation cinematics: the clock held at chosen seconds of each form's
// cinematic (framing, timing and shader errors only; judge the look on the real GPU). One Chromium, closed at the end.
//   DIST=~/juno-cap/dist_cine [STEP=0.3] ~/bin/heavy node tools/transform/cine_sheet.mjs OUTDIR [forms] [quality]
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
const [out, formsArg = '', quality = 'mobile'] = process.argv.slice(2);
const port = process.env.PORT || '4799';
const srv = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1', '--directory', process.env.DIST], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const browser = await chromium.launch({ executablePath: process.env.SHELL_CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[console]', m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${port}/cine.html?quality=${quality}`);
  await page.waitForFunction(() => !!(window.__cine && window.__cine.state.ready), null, { timeout: 300000 });
  const forms = formsArg ? formsArg.split(',') : ['brawn', 'onetwo', 'rush', 'uturn', 'hangtime', 'airmail'];
  for (const f of forms) {
    await page.evaluate((f) => { window.__cine.cine.hold = 0.05; window.__cine.go(f); }, f);
    await page.waitForFunction(() => window.__cine.cine.active && window.__cine.cine.spec, null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    const sp = await page.evaluate(() => { const s = window.__cine.cine.spec; return { b: s.beats, shout: s.shout, shots: s.shots.map((x) => x.t) }; });
    // STEP=0.3 samples the whole cinematic every 0.3 s (never on a cut); default is the middle of every shot
    const step = Number(process.env.STEP || 0);
    let ts = [...sp.shots.map((t, i) => (t + (sp.shots[i + 1] ?? sp.b.out)) / 2), sp.b.fall + 0.35];
    if (step > 0) { ts = []; for (let t = 0.12; t < sp.b.out; t += step) ts.push(t); }
    ts.sort((a, b) => a - b);
    let i = 0;
    for (const t of ts) {
      await page.evaluate((t) => { window.__cine.cine.hold = t; }, t);
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${out}/${f}_${String(i++).padStart(2, '0')}_${t.toFixed(2)}.jpg`, quality: 70 });
    }
    console.log(f, ts.map((x) => x.toFixed(2)).join(' '));
    await page.evaluate(() => { const c = window.__cine.cine; c.hold = null; c.skip(); });
    await page.waitForTimeout(800);
  }
} finally { await browser.close(); srv.kill(); }
