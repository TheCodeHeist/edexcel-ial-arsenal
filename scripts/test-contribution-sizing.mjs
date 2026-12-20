import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const css=await readFile(new URL('../src/styles/contribution-dialog.css',import.meta.url),'utf8');
assert.match(css,/width: 60vw; height: min\(86dvh, 860px\);[^\n]*max-height: 86dvh/);
assert.match(css,/width: 100%; height: 90dvh; max-width: none; max-height: 90dvh/);
assert.match(css,/width: 80vw; height: auto;[^\n]*max-height: 90dvh/);
assert.match(css,/\(max-height: 600px\) and \(pointer: coarse\)/);
assert.match(css,/grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
assert.match(css,/\.correction-body \{ flex: 1; min-height: 0; overflow-y: auto/);
assert.match(css,/\.correction-dialog \[hidden\] \{ display: none !important/);
// the phone sheet's corners come from the shared sheet token (src/styles/tokens.css), like every other sheet
assert.match(css,/border-radius: var\(--sheet-r\)/);
console.log('8 contribution sizing source assertions passed; browser layout still requires validation');
