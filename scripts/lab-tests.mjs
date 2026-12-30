/* Runs the browser tests of the labs, drawers and phone layout (every scripts/test-* that uses Playwright), so that
   nobody has to remember which one wants which address or setting. They aren't part of the build or CI.

     pnpm run build                             # they open the built site
     node scripts/lab-tests.mjs                 # all of them
     node scripts/lab-tests.mjs drawer atoms    # only those with "drawer" or "atoms" in the name

   Playwright isn't a dependency of the site. If it is installed somewhere else, say where with PLAYWRIGHT_MODULE, and
   CHROMIUM_EXECUTABLE if its own Chromium isn't installed. The full output of each test is kept in the folder
   printed at the end. LAB_TESTS_AT_ONCE changes how many run together (4): more makes a slow computer miss timeouts. */
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as astro from 'astro';

const root = fileURLToPath(new URL('..', import.meta.url));
// these open a component on its own, straight from src/, which only the dev server can serve
const NEEDS_DEV = new Set(['test-persistent-group.mjs', 'test-persistent-drawer.mjs', 'test-dialog-layer.mjs']);
// takes screen widths, not the site's address, as its arguments
const NO_ADDRESS = new Set(['test-phone-carousel-inventory.mjs']);
// these take a minute or more, so they start first and nothing is left waiting for them at the end
const SLOW = ['test-drawer-scroll-edge.mjs', 'test-native-custom-scrollports.mjs', 'test-phone-carousel-inventory.mjs', 'test-pull-drawer-motion.mjs'];
const LIMIT = 5 * 60_000;

const wanted = process.argv.slice(2);
const tests = readdirSync(join(root, 'scripts'))
  .filter((f) => /^test-.*\.[cm]js$/.test(f) && readFileSync(join(root, 'scripts', f), 'utf8').includes('PLAYWRIGHT_MODULE'))
  .filter((f) => !wanted.length || wanted.some((w) => f.includes(w)));
if (!tests.length) { console.error('No lab test has that in its name.'); process.exit(1); }
try { createRequire(import.meta.url).resolve(process.env.PLAYWRIGHT_MODULE || 'playwright'); }
catch { console.error('Playwright not found. Install it anywhere and set PLAYWRIGHT_MODULE to its folder.'); process.exit(1); }
if (tests.some((f) => !NEEDS_DEV.has(f)) && !existsSync(join(root, 'dist/index.html'))) {
  console.error('Build the site first: pnpm run build'); process.exit(1);
}

const logs = mkdtempSync(join(tmpdir(), 'arsenal-lab-tests-'));
const freePort = () => new Promise((done) => {
  const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); });
});

// Astro's own functions, not its command: run by an AI agent, the command leaves its server behind in the background.
async function serve(start) {
  const server = await start({ root, logLevel: 'error', server: { host: '127.0.0.1', port: await freePort() }, devToolbar: { enabled: false } });
  return `http://127.0.0.1:${server.port ?? server.address.port}`;
}

function run(file, url) {
  const started = Date.now(), log = join(logs, file + '.log');
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(root, 'scripts', file), ...(NO_ADDRESS.has(file) ? [] : [url])], {
      cwd: root, timeout: LIMIT, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ARSENAL_URL: url, BASE_URL: url, CARBON_URL: url + '/chemistry/carbon-alchemy/', CHROMIUM_PATH: process.env.CHROMIUM_EXECUTABLE ?? '' },
    });
    const out = createWriteStream(log);
    child.stdout.pipe(out, { end: false }); child.stderr.pipe(out, { end: false });
    child.on('close', (code) => out.end(() => {
      const ok = code === 0, why = ok ? '' : readFileSync(log, 'utf8').split('\n').find((l) => /Error|FAIL/.test(l)) ?? (code === null ? 'took too long' : '');
      console.log(`${ok ? 'pass' : 'FAIL'}  ${file}  ${Math.round((Date.now() - started) / 1000)}s${why ? '\n      ' + why.trim().slice(0, 200) : ''}`);
      done(ok);
    }));
  });
}

const built = tests.some((f) => !NEEDS_DEV.has(f)) ? await serve(astro.preview) : '';
const dev = tests.some((f) => NEEDS_DEV.has(f)) ? await serve(astro.dev) : '';
const queue = [...tests].sort((a, b) => Number(SLOW.includes(b)) - Number(SLOW.includes(a))), failed = [];
await Promise.all(Array.from({ length: Number(process.env.LAB_TESTS_AT_ONCE) || 4 }, async () => {
  for (let f; (f = queue.shift());) if (!await run(f, NEEDS_DEV.has(f) ? dev : built)) failed.push(f);
}));
console.log(`\n${tests.length - failed.length} of ${tests.length} passed.${failed.length ? ` Failed: ${failed.join(', ')}` : ''}\nFull output: ${logs}`);
process.exit(failed.length ? 1 : 0);
