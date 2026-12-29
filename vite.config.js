import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The built page may load nothing from anywhere else, nor send anything there. The dev server
// is left out, as it puts scripts and styles of its own into the page.
const POLICY = "default-src 'self'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
const policy = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' },
  ],
};

export default defineConfig({
  base: './', // so that the site works in any folder, such as /Heroes-Vantage/ on GitHub Pages
  plugins: [react(), tailwind(), policy],
  worker: { format: 'es' },
  build: {
    assetsInlineLimit: 0, // the policy above lets nothing be fetched from a data: address
    modulePreload: { polyfill: false },
    license: { fileName: 'licenses/packages.md' },
  },
  server: { watch: { ignored: ['**/pack/**'] } },
});
