import { defineConfig } from 'vite';

/** Social cards need absolute URLs. The deploy workflow sets SITE_URL; elsewhere the tags fall back to relative paths. */
const siteUrl = (process.env.SITE_URL ?? './').replace(/\/?$/, '/');

// `base: './'` keeps every asset URL relative, so the same build works at
// https://user.github.io/any-repo-name/, at a custom domain root, or from a sub-folder.
export default defineConfig({
  base: './',
  plugins: [{ name: 'site-url', transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', siteUrl) }],
  build: {
    target: 'es2021',
    chunkSizeWarningLimit: 900,
    rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined) } },
  },
});
