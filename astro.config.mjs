// @ts-check
import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import { GATEWAY } from './src/lib/gatewayConfig.mjs';


// Static site: every page is pre-rendered at build time into dist/.
// Standalone simulations in public/ are copied as-is.
export default defineConfig({
  site: 'https://ial-arsenal.thecodeheist.is-a.dev',
  integrations: [svelte()],
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  /* Content Security Policy, written into each page as a <meta> tag. Its job is to stop a script that slipped into
     a page (say through an AI reply) from running: only our own files, the inline scripts Astro hashes at build
     time, and the few hosts the tools load code from may run. Everything else (images, frames, fetches) stays open
     to https, because community resources embed arbitrary sites and the AI providers call their own APIs.
     The headers a <meta> tag can't carry (frame-ancestors and friends) are in vercel.json. */
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "form-action 'self'",
        'img-src * data: blob:',
        'media-src * data: blob:',
        'font-src * data:',
        'connect-src * data: blob:',
        'frame-src https:',
        "worker-src 'self' blob:",
        "manifest-src 'self'",
      ],
      scriptDirective: {
        resources: [
          "'self'",
          // wasm: on-device voice typing runs Whisper in WebAssembly
          "'wasm-unsafe-eval'",
          'https://js.puter.com', // Kernel's default AI provider (ai.ts)
          'https://www.geogebra.org', 'https://cdn.geogebra.org', // the Graph lab (geogebra.ts)
          // transformers.js for on-device voice typing (voice.ts). Pinned to the exact immutable package path,
          // not the whole CDN: jsdelivr serves every npm package, so allowlisting the bare origin would let any
          // future injected <script src="https://cdn.jsdelivr.net/…"> run. The version here must track voice.ts.
          'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.1/',
          ...(GATEWAY.url ? ['https://challenges.cloudflare.com'] : []), // the suggestion form's person check (gateway.ts)
          // the one inline handler: the paper page's "Browse papers"
          { resource: "'unsafe-hashes'", kind: 'attribute' },
        ],
        hashes: [
          { hash: 'sha256-tPXpnxBwAV944l+Z4/Z/WuFSRr8tWfy+ntO7Fv+fDRw=', kind: 'attribute' },
        ],
      },
      // Styles can't run code, and KaTeX, GeoGebra and Puter all write inline styles, so they stay open.
      styleDirective: { resources: ["'self'", "'unsafe-inline'", 'https:'] },
    },
  },
  // Past papers moved from /<subject>/papers/ to their own section, /papers/<subject>/; keep old links working.
  // /papers/ was a page of its own; the home page's subjects do its job. Addresses from /next/ are in vercel.json.
  redirects: {
    '/papers': '/#subjects-h',
    '/[subject]/papers': '/papers/[subject]',
    '/[subject]/papers/[paper]': '/papers/[subject]/[paper]',
    '/[subject]/topics': '/papers/[subject]/topics',
    '/[subject]/topics/[topic]': '/papers/[subject]/topics/[topic]',
  },
});
