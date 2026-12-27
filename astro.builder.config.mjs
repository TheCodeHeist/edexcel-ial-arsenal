// @ts-check
/* The course studio (issue #11): a second, small static site built from this repo, served on its own from Cloudflare
   Pages (docs/decisions.md). It shares the site's components, styles and course code, and builds the registry data it
   needs in, so it's rebuilt on every push to main:

     pnpm run build:builder      → dist-builder/

   Static files only, like the site: no server code. Its pages are in builder/src/. */
import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import { GATEWAY } from './src/lib/gatewayConfig.mjs';

export default defineConfig({
  srcDir: './builder/src',
  outDir: './dist-builder',
  publicDir: './public',
  integrations: [svelte()],
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  markdown: { syntaxHighlight: false },   // no Markdown pages here, and Shiki's inline styles clash with the CSP
  // The same rule as the site's (astro.config.mjs): only our own scripts, and the gateway's person check, may run.
  security: {
    csp: {
      directives: ["default-src 'self'", "base-uri 'self'", "object-src 'none'", "form-action 'self'", 'img-src * data: blob:',
        'font-src * data:', 'connect-src * data: blob:', 'frame-src https:', "worker-src 'self' blob:"],
      scriptDirective: { resources: ["'self'", ...(GATEWAY.url ? ['https://challenges.cloudflare.com'] : [])] },
      styleDirective: { resources: ["'self'", "'unsafe-inline'", 'https:'] },
    },
  },
});
