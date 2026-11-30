// Contact sheet of the models for quick checks (headless SwiftShader: shapes and colours only, NOT the real look).
//   node tools/art/sheet.mjs OUT.png [who,...]   (needs `npx vite preview --port 4796` of a fresh build running)
import { chromium } from '@playwright/test';
const out = process.argv[2] || '/tmp/sheet.png';
const who = (process.argv[3] || 'human,brawn,onetwo,rush,uturn,hangtime,airmail,hound,varnisher,shell').split(',');
// SHEET_ZOOM=2 closes in on the upper body; SHEET_YAWS=0.4,3.1 picks the angles
const yaws = process.env.SHEET_YAWS ? process.env.SHEET_YAWS.split(',').map(Number) : [0.6, Math.PI * 0.5, Math.PI];
const zoom = +(process.env.SHEET_ZOOM || 1);
const b = await chromium.launch({ executablePath: process.env.SHELL_CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const PX = +(process.env.SHEET_PX || 420); const pg = await b.newPage({ viewport: { width: PX, height: PX } });
pg.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning' || /Shader|Program/.test(m.text())) console.log('page:', m.text()); });
await pg.goto(`http://127.0.0.1:4796/reveal.html?set=${who.join(',')}&autostart=0`);
await pg.waitForFunction(() => window.__juno && window.__juno.ready, null, { timeout: 120000 });
const shots = [];
for (const w of who) for (const y of yaws) { const info = await pg.evaluate(([w, y, z]) => window.__juno.pose(w, '', 30, y, 0, z), [w, y, zoom]); shots.push(await pg.screenshot()); if (y === yaws[0]) console.log(w, JSON.stringify(info)); }
await b.close();
// tile with ffmpeg via a temp dir
import { writeFileSync, mkdirSync } from 'node:fs'; import { execSync } from 'node:child_process';
const d = '/tmp/claude-1000/sheet'; execSync(`rm -rf ${d}`); mkdirSync(d, { recursive: true });
shots.forEach((s, i) => writeFileSync(`${d}/s${String(i).padStart(3, '0')}.png`, s));
execSync(`ffmpeg -y -loglevel error -framerate 1 -i ${d}/s%03d.png -vf tile=${yaws.length * 2}x${Math.ceil(shots.length / (yaws.length * 2))} -frames:v 1 ${out}`);
console.log('sheet', out);
