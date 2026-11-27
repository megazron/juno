// Measure what the live score costs on the audio thread (Chrome's AudioRenderCapacity: the share of each render quantum used),
// piece by piece, full and lite, and for the pre-rendered stems. Headless shell, real-time audio into a null sink.
// Usage: node tools/music/cpu.mjs DIST_DIR '[["l1-3",3,false],["l1-3",3,true],["l1-3",3,true,true]]' [SECS]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { chromium } from '@playwright/test';
const [dist, jobs, secs] = process.argv.slice(2);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.css': 'text/css' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); const f = u.startsWith('/audio/') ? path.join(root, 'public', u) : path.join(dist, u === '/' ? 'music.html' : u);
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch({ executablePath: process.env.SHELL_CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`, args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage(); page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/music.html`); await page.waitForFunction(() => window.__score?.ready);
  for (const [id, x, lite, stems] of JSON.parse(jobs)) console.log(JSON.stringify(await page.evaluate(([a, b, c, d, e]) => window.__score.measure(a, b, c, d, e), [id, x, +(secs || 20), !!lite, !!stems])));
} finally { await browser.close(); srv.close(); }
