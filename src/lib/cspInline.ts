/* The CSP (astro.config.mjs) only runs inline scripts whose SHA-256 is listed in the page's policy. Astro hashes
   the scripts it bundles, but not `is:inline` ones, so a layout that needs a script to run before first paint
   hashes it here at build time and adds the hash to the page with Astro.csp.insertScriptHash. The hash is taken
   from the exact text that set:html writes, so editing the script can never leave a stale hash behind. */
// Web Crypto rather than node:crypto: the project has no Node type definitions, and both run the same at build time.
export async function scriptHash(text: string): Promise<`sha256-${string}`> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return `sha256-${btoa(String.fromCharCode(...digest))}`;
}
