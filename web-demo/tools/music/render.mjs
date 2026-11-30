// Render score plans offline in headless Chromium (OfflineAudioContext; no GPU, no sound card) to 16-bit WAVs.
// Usage: node tools/music/render.mjs DIST_DIR PLANS.json OUT_DIR    (DIST_DIR from vite.music.mjs; samples come from public/audio/score)
// A plan: { "name": "title_x0", "id": "title", "secs": 60, "at": [[0, 0], [20, 2]], "stings": [[10, "transform"]], "from": 0 }
// or { "name": "st_l1-1_2", "id": "l1-1", "loops": 2, "solo": 2 } (two whole loops of one stem; writes NAME.json with the loop length)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { chromium } from '@playwright/test';
const [dist, plansFile, out] = process.argv.slice(2);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const plans = JSON.parse(fs.readFileSync(plansFile, 'utf8')); fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.css': 'text/css' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); const f = u.startsWith('/audio/') ? path.join(root, 'public', u) : path.join(dist, u === '/' ? 'music.html' : u);
  if (!f.startsWith(root) && !f.startsWith(path.resolve(dist))) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const port = srv.address().port, browser = await chromium.launch({ executablePath: process.env.SHELL_CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`, args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage(); page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(`http://127.0.0.1:${port}/music.html`); await page.waitForFunction(() => window.__score?.ready);
  if (process.env.LOOPS) { console.log(JSON.stringify(await page.evaluate(() => Object.fromEntries(window.__score.ids.map((i) => [i, window.__score.loopSecs(i)]))))); }
  for (const p of plans) {
    if (p.loops) { p.loop = await page.evaluate((i) => window.__score.loopSecs(i), p.id); p.secs = p.loop * p.loops; fs.writeFileSync(path.join(out, p.name + '.json'), JSON.stringify({ loop: p.loop })); }   // whole loops (seam checks, phone stems)
    const t0 = Date.now(); const r = await page.evaluate((pl) => window.__score.render(pl), p);
    const pcm = Buffer.from(r.pcm, 'base64'), hdr = Buffer.alloc(44);
    hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + pcm.length, 4); hdr.write('WAVE', 8); hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(2, 22);
    hdr.writeUInt32LE(r.sr, 24); hdr.writeUInt32LE(r.sr * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(pcm.length, 40);
    fs.writeFileSync(path.join(out, p.name + '.wav'), Buffer.concat([hdr, pcm]));
    console.log(p.name, 'peak', r.peak.toFixed(3), ((Date.now() - t0) / 1000).toFixed(1) + 's');
  }
} finally { await browser.close(); srv.close(); }
