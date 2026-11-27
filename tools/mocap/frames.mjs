// Headless (SwiftShader) frame tiles of the captured idle and run on the real models, from the reveal page's pose hook:
// shapes and timing only, not the look. Needs `npx vite preview --outDir DIST --port 4799` of a fresh build.
//   node tools/mocap/frames.mjs OUT.png who[,who] clip[,clip] [frames=12] [step=5] [yaw=1.2]
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs'; import { execSync } from 'node:child_process';
const [out, whoS, clipS, nS, stepS, yawS] = process.argv.slice(2);
const who = whoS.split(','), clips = clipS.split(','), n = +(nS || 12), step = +(stepS || 5), yaw = +(yawS || 1.2);
const b = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 300, height: 360 } });
pg.on('console', (m) => { if (m.type() === 'error') console.log('page:', m.text()); });
await pg.goto(`http://127.0.0.1:4799/reveal.html?set=${who.join(',')}&autostart=0&sound=0`);
await pg.waitForFunction(() => window.__juno && window.__juno.ready, null, { timeout: 120000 });
const shots = [];
for (const w of who) for (const c of clips) for (let i = 0; i < n; i++) { await pg.evaluate(([w, c, f, y]) => window.__juno.pose(w, c === 'idle' ? '' : c, f, y, 0, 1), [w, c, i * step, yaw]); shots.push(await pg.screenshot()); }
await b.close();
const d = '/tmp/claude-1000/mocap-frames'; execSync(`rm -rf ${d}`); mkdirSync(d, { recursive: true });
shots.forEach((s, i) => writeFileSync(`${d}/s${String(i).padStart(3, '0')}.png`, s));
execSync(`ffmpeg -y -loglevel error -framerate 1 -i ${d}/s%03d.png -vf tile=${n}x${Math.ceil(shots.length / n)} -frames:v 1 ${out}`);
execSync(`rm -rf ${d}`);
console.log('tiles', out);
