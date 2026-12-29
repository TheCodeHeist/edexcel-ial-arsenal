/* Every address the site has ever served must keep working. Printed QR codes, search results, other people's links and
   AI assistants all point at them, and the redesign's move out of /next/ changes which page answers.

   scripts/addresses.json is the list, grouped so it stays small: each entry is a set of folders that all hold the same
   names ("" is the folder itself). This runs after `astro build` and follows each address the way a visitor would:
   a page or file in dist/, a redirect page Astro wrote, or a rule in vercel.json. An address that leads nowhere fails
   the build.

   One exception: a single topic page may go when its last question is re-tagged. That is a warning, unless many go at once.

     node scripts/address-check.mjs           check dist/
     node scripts/address-check.mjs --add     add dist/'s new addresses to the list (it never removes any) */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.resolve(ROOT, process.env.ADDRESS_DIST || 'dist');
const LIST = path.join(ROOT, 'scripts/addresses.json');
const RULES = JSON.parse(fs.readFileSync(process.env.ADDRESS_RULES || path.join(ROOT, 'vercel.json'), 'utf8')).redirects ?? [];
const MAX_TOPICS_GONE = 20;

/* ---------- what dist/ serves ---------- */

const files = new Set(fs.readdirSync(DIST, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
  .map((e) => '/' + path.relative(DIST, path.join(e.parentPath, e.name)).split(path.sep).join('/')));
/* pages, and the plain files AI assistants are told to open (llms.txt); other JSON is the site's own plumbing */
const isPublic = (f) => f.endsWith('/index.html') || /^\/(ai\/.*\.txt|kernel\/.*\.json|llms\.txt)$/.test(f);
const served = [...files].filter(isPublic).map((f) => f.replace(/index\.html$/, ''));

/* ---------- the list ---------- */

const split = (a) => { const m = /^(.*\/)([^/]*\/?)$/.exec(a.length > 1 && a.endsWith('/') ? a.slice(0, -1) : a); return a === '/' ? ['/', ''] : [m[1], m[2] + (a.endsWith('/') ? '/' : '')]; };
const read = () => (fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : []).flatMap((g) => g.in.flatMap((d) => g.names.split(' ').map((n) => d + n)));

if (process.argv.includes('--add')) {
  const byName = new Map();
  for (const a of new Set([...read(), ...served])) { const [d, n] = split(a); byName.set(n, [...(byName.get(n) ?? []), d]); }
  const groups = new Map();
  for (const [n, dirs] of byName) { const k = dirs.sort().join(' '); groups.set(k, [...(groups.get(k) ?? []), n]); }
  const out = [...groups].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, names]) => JSON.stringify({ in: k.split(' '), names: names.sort().join(' ') }));
  fs.writeFileSync(LIST, `[\n${out.join(',\n')}\n]\n`);
}

/* ---------- following an address ---------- */

/* The part of Vercel's rule syntax we use: :name, :name(regex) and :name*. As strict as Vercel about the final slash:
   "/next/:rest*" does not match "/next/about/" there, so "(.*)" is what catches our addresses. */
const rules = RULES.map((r) => {
  const names = [];
  const re = r.source.replace(/\/:(\w+)\*|:(\w+)(?:\(([^)]*)\))?/g, (_, many, one, pattern) => {
    names.push(many ?? one);
    return many ? '(?:/([^/]+(?:/[^/]+)*))?' : `(${pattern ?? '[^/]+'})`;
  });
  return { re: new RegExp(`^${re}$`), names, to: r.destination };
});
function viaRule(a) {
  for (const { re, names, to } of rules) {
    const m = re.exec(a);
    if (m) return names.reduce((s, n, i) => s.replace(new RegExp(`:${n}\\*?`), m[i + 1] ?? ''), to).split('#')[0].replace(/\/{2,}/g, '/');
  }
}
/** null when the address works, else why not. Rules come first, as on Vercel. */
function problem(address) {
  let a = address;
  for (let hop = 0; hop < 4; hop++) {
    const next = viaRule(a);
    if (next !== undefined) { a = next; continue; }
    if (files.has(a)) return null;
    const file = `${a.replace(/\/$/, '')}/index.html`;
    if (!files.has(file)) return a === address ? 'no page' : `leads to ${a}, which has no page`;
    const fd = fs.openSync(path.join(DIST, file)), buf = Buffer.alloc(600);
    fs.readSync(fd, buf, 0, 600, 0); fs.closeSync(fd);
    const stub = /http-equiv="refresh" content="\d+;\s*url=([^"]+)"/.exec(buf.toString());
    if (!stub) return null;
    a = decodeURI(stub[1]).split('#')[0];
  }
  return 'redirects too many times';
}

const all = read();
const bad = all.map((a) => [a, problem(a)]).filter(([, why]) => why);
const topics = bad.filter(([a]) => /\/topics\/[^/]+\/$/.test(a));
const failed = topics.length > MAX_TOPICS_GONE ? bad : bad.filter((x) => !topics.includes(x));
for (const [a, why] of topics.slice(0, 20)) console.warn(`address-check: topic page gone: ${a} (${why})`);
for (const [a, why] of failed.slice(0, 40)) console.error(`address-check: ${a}: ${why}`);
if (failed.length) {
  console.error(`address-check: ${failed.length} of ${all.length} addresses no longer work. Keep the page, or redirect it in vercel.json.`);
  process.exit(1);
}
console.log(`address-check: all ${all.length - topics.length} known addresses work.`);
