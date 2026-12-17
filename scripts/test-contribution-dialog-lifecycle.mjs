/* Exercise the actual contribution form's script with built HTML and a simulated upstream page lifecycle.
   No network, external navigation, account, Turnstile or repository writes are used. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import ts from 'typescript';
import { SITE, CONTRIBUTIONS, contributionPost, isContributionProduction, readSuggestUrl, subjectOfPaper } from '../src/lib/contribute.ts';
import { makeCorrectionDraft } from '../src/lib/correctionDraft.ts';
import { makeSuggestionDraft } from '../src/lib/suggestionDraft.ts';
import { createContributionMotion } from '../src/lib/contributionMotion.ts';
import { sandboxAllowed, correctionPayload, suggestionPayload } from '../src/lib/sandboxSubmission.mjs';
const sandboxEnabled = process.argv.includes('--sandbox');
const SANDBOX_CONFIG = {origin:'https://isolated-sandbox.example',endpoint:'https://queue.example',siteKey:'testpublickey123'};
const origin = sandboxEnabled ? SANDBOX_CONFIG.origin : process.argv[2] || 'https://preview.example';
const prepared = new WeakMap();
function mountSandboxSubmission(dialog,enabled,signal,config) {
  const allowed = sandboxAllowed(enabled,origin,config);
  const box = dialog.querySelector('[data-sandbox-submit]');
  const start = box.querySelector('[data-sandbox-start]');
  const reset = () => { box.hidden=true; start.disabled=true; prepared.delete(dialog); };
  reset(); dialog.addEventListener('close',reset); signal.addEventListener('abort',reset,{once:true});
  return {allowed,reset,prepare(kind,payload){if(allowed){prepared.set(dialog,{kind,payload});box.hidden=false;start.disabled=false;}}};
}
const production = origin === SITE || origin === 'https://edexcel-ial-arsenal.vercel.app';
assert.equal(isContributionProduction(origin), production);
assert.equal(isContributionProduction('https://edexcel-ial-arsenal.vercel.app.example.org'), false);
assert.equal(isContributionProduction('http://edexcel-ial-arsenal.vercel.app'), false);

const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');
const guideHtml = await read('dist/next/contribute/index.html');
const resourceHtml = await read('dist/next/physics/resources/index.html');
const dom = new JSDOM(guideHtml, {
  url: origin + '/next/contribute/', runScripts: 'outside-only',
});
const w = dom.window, doc = w.document;
w.fetch = async () => { throw new Error('Draft must not send requests'); };
w.matchMedia = () => ({ matches: false });
w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
w.HTMLDialogElement.prototype.close = function () {
  this.removeAttribute('open');
  this.dispatchEvent(new w.Event('close'));
};
const inits = [];
let ctrl = new w.AbortController();
const onPage = (_url, init) => { inits.push(init); init(ctrl.signal); };
const deps = { SITE, contributionPost, isContributionProduction, readSuggestUrl, subjectOfPaper, makeCorrectionDraft,
  makeSuggestionDraft, createContributionMotion, onPage, SANDBOX_CONFIG, correctionPayload, suggestionPayload, mountSandboxSubmission };
const component = await read('src/components/contribute/ContributionDialog.astro');
const script = component.split('<script>')[1].split('</script>')[0]
  .replace(/^\s*import .*?;\s*$/gm, '').replace(/import\.meta\.url/g, JSON.stringify('/contribution')).replace(/import\.meta\.env\.PUBLIC_CONTRIBUTION_SANDBOX/g, JSON.stringify(String(sandboxEnabled)));
const { outputText } = ts.transpileModule(script, { compilerOptions: { target: ts.ScriptTarget.ES2022 } });
new w.Function(...Object.keys(deps), outputText)(...Object.values(deps));

const form = () => doc.querySelector('#contribution-dialog');
function click(a) {
  assert.ok(a, 'context link exists');
  const event = new w.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
  a.dispatchEvent(event);
  assert.ok(event.defaultPrevented, 'ordinary click intercepted');
}
function card(kind) { return doc.querySelector('.contrib-card[href*="do=' + kind + '"]'); }
const picked = (dialog) => dialog.querySelector('[data-kinds] input:checked').value;
function pick(dialog, kind) {
  const radio = dialog.querySelector('[data-kinds] input[value="' + kind + '"]');
  radio.checked = true;
  radio.dispatchEvent(new w.Event('change', { bubbles: true }));
}
function field(dialog, name, value) {
  const f = dialog.querySelector('[data-kind]:not([disabled]) [name="' + name + '"]') ??
    dialog.querySelector('[name="' + name + '"]');
  assert.ok(f, 'field exists: ' + name);
  if (f.type === 'checkbox') f.checked = value; else f.value = value;
  f.dispatchEvent(new w.Event('input', { bubbles: true }));
}
function draft(dialog) {
  const form = dialog.querySelector('form');
  form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  assert.equal(dialog.querySelector('[data-result]').hidden, false, dialog.querySelector('[data-status]').textContent);
  assert.equal(dialog.querySelector('form').hidden, true);
  assert.ok(dialog.querySelectorAll('[data-draft] dt').length > 0);
  const proceed = dialog.querySelector('[data-continue]');
  assert.equal(proceed.hidden, !production);
  assert.equal(proceed.hasAttribute('href'), production);
  if (production) {
    const url = new URL(proceed.href);
    assert.equal(url.origin, 'https://github.com');
    assert.equal(url.searchParams.has('template'), false);
    assert.ok(url.searchParams.get('body').startsWith('<!-- arsenal-form: ' + picked(dialog) + ' -->'));
  }
  const box=dialog.querySelector('[data-sandbox-submit]');
  assert.equal(box.hidden,!sandboxEnabled);
  assert.equal(box.querySelector('[data-sandbox-start]').disabled,!sandboxEnabled);
  if(sandboxEnabled){assert.equal(prepared.get(dialog).kind,picked(dialog));assert.ok(prepared.get(dialog).payload);}

}
function close(dialog) { dialog.querySelector('[data-close]').click(); assert.equal(dialog.open, false); }

try {
  const first = form();
  const answers = {
    correction: {paper:'WPH11_2020_01', part:'2', what:'Something else', details:'Synthetic correction for a draft only.'},
    'mcq-explanation': {paper:'WPH11_2020_01',part:'2',right:'Synthetic explanation for regression tests.',wrong_A:'Synthetic incorrect option explanation.',checks:true},
    resource: {subject:'Physics',points:'1.1',url:'https://example.org/notes',title:'Synthetic resource',type:'Notes or revision sheet',creator:'Example',why:'A synthetic description for testing.',checks:true},
    recall: {resource:'r12',checks:true},
    feedback: {kind:'An idea',details:'Synthetic feedback to exercise local draft review.'},
  };
  for (const { kind, label } of CONTRIBUTIONS) {
    const trigger = card(kind);
    click(trigger);
    assert.ok(first.open);
    assert.equal(picked(first), kind);
    assert.equal(first.querySelector('[data-dialog-title]').textContent, label);
    assert.equal(trigger.querySelector('b').textContent, label, 'the card and the form use the same words');
    for (const [k,v] of Object.entries(answers[kind])) field(first,k,v);
    if (kind === 'recall') {
      first.querySelector('[data-question-text]').value='Synthetic question for regression tests?';
      first.querySelector('[data-answer]').value='Synthetic answer';
    }
    draft(first);
    first.querySelector('[data-edit]').click();
    assert.equal(first.querySelector('form').hidden, false);
    assert.equal(first.querySelector('[data-sandbox-submit]').hidden,true);
    assert.equal(prepared.has(first),false);
    draft(first);
    close(first);
    assert.equal(doc.activeElement, trigger);
  }

  // Switching keeps what was typed and what the button knew.
  const paperLink = doc.createElement('a');
  paperLink.href = '/contribute/?do=correction&paper=WPH11_2020_01&part=2';
  paperLink.dataset.correctionParts = JSON.stringify([{label:'2',mcq:true}]);
  paperLink.dataset.correctionQuestion = '2';
  doc.body.append(paperLink);
  click(paperLink);
  assert.match(first.querySelector('[data-context]').textContent,/WPH11_2020_01 · Question 2/);
  field(first,'details','Synthetic text that must survive a switch.');
  pick(first,'mcq-explanation');
  assert.equal(first.querySelector('[data-kind="mcq-explanation"] [name="paper"]').value,'WPH11_2020_01');
  pick(first,'feedback');
  assert.equal(first.querySelector('[data-credit]').hidden,true);
  pick(first,'correction');
  assert.equal(first.querySelector('[data-kind="correction"] [name="details"]').value,'Synthetic text that must survive a switch.');
  field(first,'what','The MCQ answer is wrong'); field(first,'answer','B');
  draft(first);
  assert.match(first.querySelector('[data-post]').value,/### Paper\n\nWPH11_2020_01\n/);

  // Navigating away with an open modal must close it and remove old delegated listeners.
  ctrl.abort();
  assert.equal(first.open,false);
  function swap(html, pathname) {
    const parsed = new w.DOMParser().parseFromString(html,'text/html');
    doc.body.replaceWith(doc.adoptNode(parsed.body));
    w.history.replaceState({},'',pathname);
    ctrl = new w.AbortController();
    for (const init of inits) init(ctrl.signal);
  }
  swap(resourceHtml,'/next/physics/resources/');
  const second = form();
  assert.ok(second && second !== first);
  const link = [...doc.querySelectorAll('a[href*="do=resource"]')].find(a=>new URL(a.href).searchParams.get('points'));
  click(link);
  assert.ok(second.open);
  assert.equal(first.open,false);
  assert.equal(second.querySelector('[data-kind="resource"] [name="subject"]').value,'Physics');
  assert.equal(second.querySelector('[name="points"]').value,new URL(link.href).searchParams.get('points'));
  ctrl.abort();
  assert.equal(second.open,false);

  swap(guideHtml,'/next/contribute/');
  click(card('feedback'));
  assert.ok(form().open);
  assert.equal(first.open,false);
  assert.equal(second.open,false);
  assert.equal(form().querySelector('[name="page"]').value,SITE+'/next/contribute/');
  close(form());
  click(card('correction'));
  assert.ok(form().open);
  ctrl.abort();
  assert.equal(form().open,false);

  // A Suggest button opened in a new tab: the Contribute page opens the same form, filled in.
  swap(guideHtml,'/next/contribute/?do=correction&paper=WPH11_2020_01&part=2');
  assert.ok(form().open);
  assert.equal(picked(form()),'correction');
  assert.equal(form().querySelector('[data-kind="correction"] [name="paper"]').value,'WPH11_2020_01');
  assert.equal(form().querySelector('[data-kind="correction"] input[name="part"]').value,'2');
  ctrl.abort();
  console.log('PASS: five drafts, switching, new-tab links, production/preview handoff, abort cleanup and page swaps at '+origin);
} finally { ctrl.abort(); w.close(); }
