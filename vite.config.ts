/// <reference types="vitest/config" />
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { offlineServiceWorker } from './build/offline-sw.ts';
import { productionCsp } from './build/csp.ts';

const root = import.meta.dirname;

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), productionCsp(), offlineServiceWorker(resolve(root, 'public'))],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts'],
    env: { TZ: 'Asia/Jerusalem' },
  },
});
