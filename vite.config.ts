import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, rollupOptions: { input: { main: 'index.html', reveal: 'reveal.html', music: 'music.html', cine: 'cine.html', face: 'face.html' } } },
});
