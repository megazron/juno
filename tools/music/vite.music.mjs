// Build only the score page (music.html), without public/, for the offline renderer: npx vite build -c tools/music/vite.music.mjs --outDir DIR
import { defineConfig } from 'vite';
export default defineConfig({ base: './', publicDir: false, build: { target: 'es2022', emptyOutDir: true, rollupOptions: { input: { music: 'music.html' } } } });
