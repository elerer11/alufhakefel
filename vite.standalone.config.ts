import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * בניית הקובץ היחיד (סעיף 14.3) – תהליך נפרד מהבנייה הרגילה.
 * בלי פיצול קוד, כל נכס (פונטים, איורים) מוטמע כ־data:, בלי Service Worker ובלי תיקיית public.
 * אחרי הבנייה scripts/inline-standalone.mjs מכניס את ה־JS וה־CSS לתוך index.html ומוסיף CSP עם hash לסקריפט.
 */
const root = import.meta.dirname;

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  publicDir: false,
  define: { 'import.meta.env.VITE_STANDALONE': JSON.stringify('true') },
  build: {
    target: 'es2022',
    outDir: resolve(root, 'build-standalone'),
    emptyOutDir: true,
    assetsInlineLimit: () => true,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: { output: { codeSplitting: false } },
  },
});
