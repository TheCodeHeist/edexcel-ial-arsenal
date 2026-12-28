<script lang="ts">
  /* A lesson's blocks written as Markdown (courseMarkdown.ts says how each kind of block is written). It's the same
     lesson as the block cards, as text: every change that reads cleanly becomes the lesson's blocks straight away,
     so the Layers panel, the preview and the problems list keep up. While a line can't be read, the lesson keeps its
     last good blocks and the box says which line to fix. Blocks keep their place in the editor (their uid) when their
     kind doesn't change, so the Layers panel doesn't jump. */
  import { untrack } from 'svelte';
  import { Textarea } from '../../ui/textarea';
  import { NativeSelect } from '../../ui/native-select';
  import { Collapsible } from '../../ui/collapsible';
  import AddBlock from './AddBlock.svelte';
  import { editBlock, fileBlock, type BlockType, type BuilderData, type EditLesson } from './draft.svelte';
  import { fromMarkdown, toMarkdown, MARKDOWN_EXAMPLES } from '../../../lib/papers/courseMarkdown';
  import { BLOCK_WORDS } from './words';

  let { lesson = $bindable(), data, unit, onchange }: {
    lesson: EditLesson;
    data: BuilderData;
    unit: string;
    /** a change was made (an AI-written lesson becomes the writer's) */
    onchange?: () => void;
  } = $props();

  const titleOf = (id: string) => data.resources.find((r) => r.id === id)?.title;
  const write = () => toMarkdown(lesson.blocks.map(fileBlock), titleOf);
  let md = $state(untrack(write));
  let problems = $state<string[]>([]);
  let box = $state<HTMLTextAreaElement>();

  // another lesson opened in the same editor: show its Markdown
  let shown = untrack(() => lesson.uid);
  $effect(() => {
    if (lesson.uid === shown) return;
    shown = lesson.uid;
    untrack(() => { md = write(); problems = []; });
  });

  function read() {
    const r = fromMarkdown(md);
    problems = r.problems;
    if (r.problems.length) return;
    const old = lesson.blocks;
    lesson.blocks = r.blocks.map((b, i) => ({ ...editBlock(b), ...(old[i]?.type === b.type ? { uid: old[i].uid } : {}) }));
    onchange?.();
  }

  /** Types a block's Markdown in where the cursor is, on lines of its own. */
  function insert(snippet: string) {
    const at = box?.selectionStart ?? md.length;
    const before = md.slice(0, at).replace(/\n*$/, '');
    const after = md.slice(at).replace(/^\n*/, '');
    md = `${before}${before ? '\n\n' : ''}${snippet}\n\n${after}`.replace(/\n+$/, '\n');
    read();
    const caret = before.length + (before ? 2 : 0) + snippet.length;
    requestAnimationFrame(() => { box?.focus(); box?.setSelectionRange(caret, caret); });
  }
  const add = (t: BlockType) =>
    insert(t === 'practice' ? `![[practice:${lesson.points.join(' ') || 'P1.1.1'}]]`
      : t === 'paper' ? `![[paper:${data.papers.find((p) => p.unit === unit)?.id ?? 'WMA11_2025_10'}]]`
      : MARKDOWN_EXAMPLES[t]);
  function pick(e: Event) {
    const sel = e.currentTarget as HTMLSelectElement;
    const r = data.resources.find((x) => x.id === sel.value);
    sel.value = '';
    if (r) insert(`![[${r.id}|${r.title.replace(/[|\]]/g, ' ')}]]`);
  }
</script>

<div class="lm">
  <div class="lm-tools">
    <AddBlock label="Add a block" onadd={add} />
    {#if data.resources.length}
      <NativeSelect size="sm" aria-label="Put in a video or notes the site has" onchange={pick} class="lm-pick">
        <option value="">Put in a video or notes…</option>
        {#each data.resources as r (r.id)}<option value={r.id}>{r.title} ({r.creator})</option>{/each}
      </NativeSelect>
    {/if}
  </div>
  <Textarea bind:ref={box} bind:value={md} oninput={read} rows={22} mono spellcheck="true" aria-label="The lesson as Markdown"
    aria-invalid={problems.length ? 'true' : undefined} aria-describedby={problems.length ? 'lm-problems' : undefined} class="lm-box" />
  {#if problems.length}
    <div id="lm-problems" class="lm-bad" role="status">
      <b>Fix this and the lesson updates. Until then it keeps its last good version.</b>
      <ul>{#each problems as p (p)}<li>{p}</li>{/each}</ul>
    </div>
  {/if}
  <Collapsible title="How to write each block">
    <dl class="lm-help">
      {#each Object.entries(BLOCK_WORDS) as [t, w] (t)}
        <dt>{w.label}</dt>
        <dd><pre>{MARKDOWN_EXAMPLES[t as BlockType]}</pre></dd>
      {/each}
    </dl>
    <p class="lm-note">A video or notes the site already has is written by its id, like <code>![[r11-5]]</code>; the words after <code>|</code> are only a reminder of which one it is. A line holding only <code>+++</code> starts a new text block. To write a line that starts like a block (with <code>##</code>, say) as plain text, put a <code>\</code> in front of it.</p>
  </Collapsible>
</div>

<style>
  .lm{display:flex;flex-direction:column;gap:10px;margin-top:6px}
  .lm-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
  .lm-tools :global(.lm-pick){width:auto;max-width:min(100%,360px)}
  .lm :global(.lm-box){min-height:340px;font-size:13px;line-height:1.55;tab-size:2}
  .lm-bad{padding:10px 12px;border:1px solid var(--bad);border-radius:var(--r-md);font-size:13.5px}
  .lm-bad ul{margin:6px 0 0;padding-left:18px}
  .lm-help{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:8px 14px;margin:10px 0}
  .lm-help dt{font-weight:600;font-size:13px;padding-top:6px}
  .lm-help dd{margin:0}
  .lm-help pre{margin:0;padding:8px 10px;border-radius:var(--r-sm);background:var(--wash);font:500 12px/1.5 var(--f-mono);white-space:pre-wrap;overflow-wrap:anywhere}
  .lm-note{margin:0;font-size:13px;color:var(--muted);line-height:1.5}
  .lm-note code{font:500 12px var(--f-mono)}
  @media (max-width:560px){ .lm-help{grid-template-columns:minmax(0,1fr)} .lm-help dt{padding-top:0} }
</style>
