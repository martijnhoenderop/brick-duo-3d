import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'esnext',
    sourcemap: false,
  },
  server: {
    port: 8080,
    host: '127.0.0.1',
  },
});
