import { defineConfig } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
// locally, use whichever Playwright Chromium is already installed; CI installs its own
function localChrome(): string | undefined {
  if (process.env.CI) return undefined;
  const base = `${os.homedir()}/.cache/ms-playwright`;
  if (!fs.existsSync(base)) return undefined;
  for (const d of fs.readdirSync(base).sort().reverse()) {
    for (const p of [`${base}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`, `${base}/${d}/chrome-linux64/chrome`]) if (fs.existsSync(p)) return p;
  }
  return undefined;
}
export default defineConfig({
  testDir: 'tests', timeout: 120_000, workers: 1, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4791', viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: localChrome(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] } },
  webServer: { command: 'npx vite preview --port 4791 --strictPort --host 127.0.0.1', port: 4791, reuseExistingServer: false, timeout: 60_000 },
});
