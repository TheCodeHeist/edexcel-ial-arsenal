/* Validates inline TeX expressions extracted from registry/<subject>/mcq-why/*.json
   using the exact KaTeX + mhchem stack the site uses. Reads a JSON array of strings
   from stdin and prints a JSON array of { index, tex, error } for any invalid items. */
import katex from 'katex';
import 'katex/contrib/mhchem';

const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const raw = Buffer.concat(chunks).toString('utf8').trim();
const exprs = raw ? JSON.parse(raw) : [];

if (!Array.isArray(exprs)) {
  console.error('Expected a JSON array of TeX strings on stdin.');
  process.exit(2);
}

const errors = [];
for (let index = 0; index < exprs.length; index++) {
  const tex = exprs[index];
  if (typeof tex !== 'string') {
    errors.push({ index, tex: String(tex), error: 'Expression must be a string.' });
    continue;
  }
  try {
    katex.renderToString(tex, {
      displayMode: false,
      throwOnError: true,
      strict: 'ignore',
    });
  } catch (err) {
    errors.push({
      index,
      tex,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

process.stdout.write(JSON.stringify(errors) + '\n');
process.exit(errors.length ? 1 : 0);
