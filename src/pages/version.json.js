/* Which version of the site is live: an open tab compares this with what it started on (lib/update.ts). Only this file
   holds the version. Stamped into the pages or scripts, it would make every one of them new on every deploy, and Vercel
   keeps a copy of each new file.
   The id comes from the folders that make the site, so a change to the docs or the pipeline doesn't ask anyone to refresh.
   `release` is the newest version in What's New. Reading it here also checks the whole of src/data/whats-new.md, so a
   mistake in it stops the build.
   (Plain JavaScript: it runs Node at build time, and the project has no Node types.) */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import whatsNew from '../data/whats-new.md?raw';
import { parseWhatsNew } from '../lib/whatsNew/parse';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

export const GET = () => {
  let id, at = new Date().toISOString();
  try {
    const parts = ['src', 'public', 'registry', 'astro.config.mjs', 'package.json', 'pnpm-lock.yaml'].map((p) => git('rev-parse', `HEAD:${p}`));
    id = createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 8);
    at = git('show', '-s', '--format=%cI', 'HEAD');
  } catch { // no git where it's being built
    id = (process.env.VERCEL_GIT_COMMIT_SHA ?? String(Date.now())).slice(0, 13);
  }
  return new Response(JSON.stringify({ id, at, release: parseWhatsNew(whatsNew)[0].version }), { headers: { 'Content-Type': 'application/json' } });
};
