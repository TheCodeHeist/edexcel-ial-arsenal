/* Reads src/data/whats-new.md, which people write by hand, into versions and their changes. It is strict, and says what
   is wrong and on which line, because the site's build runs it (pages/version.json.js): a slip stops there instead of
   reaching students. Plain TypeScript with no imports, so the build, the window and the tests can all use it. */

export type Kind = 'New' | 'Better' | 'Fixed';
export type Device = 'phone' | 'tablet' | 'desktop';
/** Words, words in bold, or a link to a page of the site. */
export type Bit = { text: string; bold?: boolean; href?: string };
export interface Change { kind: Kind; devices: Device[]; bits: Bit[] }
export interface Release { version: string; date: string; title: string; changes: Change[] }

const DEVICES: Record<string, Device> = { phones: 'phone', tablets: 'tablet', computers: 'desktop' };
const HEAD = /^## (\d+\.\d+(?:\.\d+)?) \| (\d{4}-\d{2}-\d{2}) \| (\S.*)$/;
const LINE = /^- (New|Better|Fixed)(?: \(([a-z, ]+)\))?: (\S.*)$/;

const parts = (v: string) => v.split('.').map(Number);
/** Above 0 when a is the newer version. */
export function compare(a: string, b: string): number {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}
/** Whether going from one version to the other is news worth opening the window for, and not only small fixes. */
export const isBig = (from: string | null, to: string) => !from || compare(parts(to).slice(0, 2).join('.'), parts(from).slice(0, 2).join('.')) > 0;

function bits(typed: string, fail: (why: string) => never): Bit[] {
  const text = typed.replace(/(\p{L})'(?=\p{L})/gu, '$1’');   // the site's apostrophe, whatever the keyboard gave
  const out: Bit[] = [];
  let at = 0;
  for (const m of text.matchAll(/\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]*)\)/g)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index) });
    if (m[1]) out.push({ text: m[1], bold: true });
    else {
      if (!/^\/(?!\/)/.test(m[3])) fail(`the link "${m[2]}" has to go to a page of the site, like (/maths/)`);
      out.push({ text: m[2], href: m[3] });
    }
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  if (out.some((b) => !b.bold && !b.href && /\*\*|\]\(/.test(b.text))) fail('some ** or [ ]( ) is opened and not closed');
  return out;
}

export function parseWhatsNew(md: string): Release[] {
  const out: Release[] = [];
  // the instructions at the top are a comment: blank them, but keep their lines, so line numbers stay right
  const lines = md.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, '')).split('\n');
  lines.forEach((raw, i) => {
    const line = raw.trim();
    const fail = (why: string): never => { throw new Error(`src/data/whats-new.md, line ${i + 1}: ${why}.\n  ${line}`); };
    if (!line) return;
    if (line.startsWith('#')) {
      const m = HEAD.exec(line) ?? fail('a heading looks like "## 2.1 | 2027-01-02 | What it is about"');
      const [, version, date, title] = m;
      const d = new Date(`${date}T00:00:00Z`);
      if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) fail(`${date} isn't a real date`);
      const above = out.at(-1);
      if (above && compare(above.version, version) <= 0) fail(`${version} comes below ${above.version}: the newest version goes first`);
      if (above && !above.changes.length) fail(`version ${above.version}, above this, has no changes`);
      out.push({ version, date, title, changes: [] });
      return;
    }
    const m = LINE.exec(line) ?? fail('a change looks like "- New: **Name**. What a student can now do"');
    const release = out.at(-1) ?? fail('a change has to come under a version heading');
    const devices = (m[2] ?? '').split(',').map((s) => s.trim()).filter(Boolean)
      .map((s) => DEVICES[s] ?? fail(`"${s}" isn't a device: use phones, tablets or computers`));
    release.changes.push({ kind: m[1] as Kind, devices, bits: bits(m[3], fail) });
  });
  if (!out.length || !out.at(-1)!.changes.length) throw new Error('src/data/whats-new.md: the last version has no changes, or there are no versions.');
  return out;
}

/** The changes this kind of screen gets. A version with nothing for it is left out. */
export const forDevice = (all: Release[], device: Device): Release[] =>
  all.map((r) => ({ ...r, changes: r.changes.filter((c) => !c.devices.length || c.devices.includes(device)) })).filter((r) => r.changes.length);
