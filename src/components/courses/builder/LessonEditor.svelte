<script lang="ts">
  /* One lesson being written: its title, time and spec points, then its blocks in order, each one a card with its own
     editor, and a + between them to put a new block in there. Headings indent what follows them, so the cards show
     the same outline as the Layers panel and the lesson page.

     An AI-written lesson is a starting point anyone may improve (docs/decisions.md): the first change a writer
     makes to its words or questions makes it theirs, so it's credited to them and no longer marked as AI.

     The blocks can also be written as Markdown (LessonMarkdown.svelte), the same lesson as text; which way a writer
     likes is remembered in this browser. */
  import { tick } from 'svelte';
  import { Input } from '../../ui/input';
  import { Button } from '../../ui/button';
  import { Icon } from '../../ui/icon';
  import { toast } from '../../ui/toast';
  import PointPicker from './PointPicker.svelte';
  import BlockEditor from './BlockEditor.svelte';
  import AddBlock from './AddBlock.svelte';
  import LessonMarkdown from './LessonMarkdown.svelte';
  import * as ToggleGroup from '../../ui/toggle-group';
  import { store } from '../../../lib/util';
  import { blankBlock, type BlockType, type BuilderData, type EditLesson } from './draft.svelte';
  import { blockDepths, blockSpan, headingLevel, moveBlock } from './tree';
  import { BLOCK_WORDS } from './words';

  let { lesson = $bindable(), groups, data, unit, problems = new Set(), focus = $bindable() }: {
    lesson: EditLesson;
    groups: BuilderData['units'][number]['groups'];
    data: BuilderData;
    unit: string;
    /** the blocks (by uid) the rules have a problem with */
    problems?: Set<string>;
    /** the block to bring into view (picked in the Layers panel or the problems list) */
    focus?: string;
  } = $props();

  const depth = $derived(blockDepths(lesson.blocks));
  let view = $state<'blocks' | 'markdown'>(store.get<string>('course-lesson-view', 'blocks') === 'markdown' ? 'markdown' : 'blocks');
  function setView(v: string | undefined) {
    view = v === 'markdown' ? 'markdown' : 'blocks';
    store.set('course-lesson-view', view);
  }

  $effect(() => {
    if (!focus) return;
    const id = focus;
    tick().then(() => {
      const el = document.getElementById(`block-${id}`);
      el?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      el?.querySelector<HTMLElement>('input, textarea, select, button')?.focus({ preventScroll: true });
    });
  });

  async function add(at: number, type: BlockType) {
    const b = blankBlock(type);
    if (type === 'heading') b.level = headingLevel(lesson.blocks, at);
    if (type === 'practice') b.points = [...lesson.points];
    lesson.blocks.splice(at, 0, b);
    claimIf(type);
    focus = b.uid;
  }
  // a heading moves with everything under it (tree.ts)
  const move = (i: number, by: -1 | 1) => { focus = undefined; moveBlock(lesson.blocks, i, by); };
  function remove(i: number) {
    const gone = $state.snapshot(lesson.blocks[i]);
    lesson.blocks.splice(i, 1);
    toast(`Removed the ${BLOCK_WORDS[gone.type].label.toLowerCase()} block.`, { action: { label: 'Undo', run: () => lesson.blocks.splice(i, 0, gone) } });
  }

  function claim() {
    if (lesson.source !== 'ai') return;
    lesson.source = 'student';
    lesson.by = undefined;
    lesson.checked = undefined;
    toast("This lesson is yours now: it'll be credited to you, and maintainers check it before it goes live.");
  }
  const claimIf = (t: BlockType) => { if (t === 'heading' || t === 'text' || t === 'table' || t === 'quiz') claim(); };
  // a change inside a block (typing, or picking the right answer) counts; just clicking into a box doesn't
  const claimClick = (e: MouseEvent) => { if ((e.target as HTMLElement).closest('button')) claim(); };
</script>

<div class="le">
  <div class="le-row">
    <label class="le-f le-title">
      <span>Title</span>
      <Input bind:value={lesson.title} placeholder="What students will see in the list" />
    </label>
    <label class="le-f le-min">
      <span>Minutes</span>
      <Input type="number" min="1" max="599" inputmode="numeric" value={lesson.minutes ?? ''}
        oninput={(e) => { const n = Number(e.currentTarget.value); lesson.minutes = n > 0 ? Math.round(n) : undefined; }} />
    </label>
  </div>
  <PointPicker {groups} bind:chosen={lesson.points} label="Spec points it covers" />
  {#if lesson.source === 'ai'}
    <p class="le-ai">An AI wrote this lesson first{lesson.checked ? ', and a maintainer checked it' : ''}. Change anything and it becomes yours, credited to you.</p>
  {/if}

  <div class="le-view">
    <ToggleGroup.Root label="Write the lesson as" value={view} onValueChange={setView} options={[['blocks', 'Blocks'], ['markdown', 'Markdown']]} />
  </div>

  {#if view === 'markdown'}
    <LessonMarkdown bind:lesson {data} {unit} onchange={claim} />
  {:else}
  <div class="le-blocks" oninput={claim} onclick={claimClick} role="presentation">
    {#each lesson.blocks as b, i (b.uid)}
      <div class="le-gap"><AddBlock compact label={`Add a block before block ${i + 1}`} onadd={(t) => add(i, t)} /></div>
      <section id={`block-${b.uid}`} class={['le-b', b.type === 'heading' && 'is-h', problems.has(b.uid) && 'is-bad']}
        style:margin-left={`${Math.min(depth[i], 2) * 18}px`} aria-label={`Block ${i + 1}: ${BLOCK_WORDS[b.type].label}`}>
        <header class="le-bh">
          <Icon name={BLOCK_WORDS[b.type].icon} width="15" height="15" aria-hidden="true" />
          <span class="le-bl">{BLOCK_WORDS[b.type].label}{b.type === 'heading' && blockSpan(lesson.blocks, i) > 1 ? ` · ${blockSpan(lesson.blocks, i) - 1} under it` : ''}</span>
          {#if problems.has(b.uid)}<span class="le-dot" title="Needs fixing"></span><span class="sr">needs fixing</span>{/if}
          <span class="le-acts">
            <Button size="sm" disabled={i === 0} aria-label={`Move block ${i + 1} up`} onclick={() => move(i, -1)}><Icon name="chevron-down" class="le-up" width="13" height="13" aria-hidden="true" /></Button>
            <Button size="sm" disabled={i + blockSpan(lesson.blocks, i) >= lesson.blocks.length} aria-label={`Move block ${i + 1} down`} onclick={() => move(i, 1)}><Icon name="chevron-down" width="13" height="13" aria-hidden="true" /></Button>
            <Button size="sm" variant="danger" onclick={() => remove(i)}>Remove</Button>
          </span>
        </header>
        <BlockEditor bind:block={lesson.blocks[i]} {lesson} {groups} {data} {unit} />
      </section>
    {/each}
    <div class="le-end"><AddBlock onadd={(t) => add(lesson.blocks.length, t)} /></div>
  </div>
  {/if}
</div>

<style>
  .le{display:flex;flex-direction:column;gap:12px}
  .le-row{display:grid;grid-template-columns:minmax(0,1fr) 96px;gap:10px;align-items:end}
  .le-f{display:flex;flex-direction:column;gap:6px;min-width:0}
  .le-f>span{font-size:13px;font-weight:600}
  .le-ai{margin:0;padding:9px 12px;border-radius:var(--r-md);background:var(--accent-soft);font-size:13.5px;line-height:1.45}
  .le-view{display:flex;justify-content:flex-end;margin-top:4px}
  .le-blocks{display:flex;flex-direction:column;margin-top:6px}
  .le-b{display:flex;flex-direction:column;gap:10px;padding:12px 14px;border:1px solid var(--hair);border-radius:var(--r-md);background:var(--card);scroll-margin-top:16px}
  .le-b.is-h{border-color:color-mix(in srgb,var(--accent) 35%,var(--hair))}
  .le-b.is-bad{border-color:var(--bad)}
  .le-bh{display:flex;align-items:center;gap:8px;color:var(--muted)}
  .le-bl{flex:1;min-width:0;font:600 11.5px/1.3 var(--f-mono);letter-spacing:.06em;text-transform:uppercase}
  .le-dot{flex:none;width:7px;height:7px;border-radius:50%;background:var(--bad)}
  .le-acts{display:flex;gap:4px}
  .le :global(.le-up){transform:rotate(180deg)}
  .le-gap{display:flex;justify-content:center;height:12px;align-items:center;margin:4px 0;opacity:.35;transition:opacity .15s}
  .le-gap:hover,.le-gap:focus-within{opacity:1}
  .le-end{margin-top:12px}
  .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  @media (hover:none){ .le-gap{opacity:1} }
</style>
