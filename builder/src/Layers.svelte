<script lang="ts">
  /* The course as one tree, like a design tool's layers (owner, 2026-12-28): the course, its sections, their lessons,
     and each lesson's blocks, with headings holding what follows them (tree.ts). Picking a lesson or block opens it;
     dragging moves it: a section among sections, a lesson anywhere in the course (drop it on a section's name to put
     it at that section's end), and a block within its lesson, a heading taking everything under it along. The editor
     has buttons for every move too, for keyboards and phones.

     A red dot marks what the rules have a problem with, so the tree is also the map of what's left to fix. */
  import { Icon } from '../../src/components/ui/icon';
  import { lessonKind } from '../../src/lib/papers/courseRules';
  import { blockDepths, blockSpan } from '../../src/components/courses/builder/tree';
  import { fileBlock, type Draft } from '../../src/components/courses/builder/draft.svelte';
  import { BLOCK_WORDS, LESSON_WORDS } from '../../src/components/courses/builder/words';

  let { draft = $bindable(), lesson, block, hurt, onpick }: {
    draft: Draft;
    /** the open lesson's uid */
    lesson?: string;
    /** the block in view */
    block?: string;
    /** uids of lessons and blocks with a problem */
    hurt: Set<string>;
    onpick: (at: { lesson?: string; block?: string }) => void;
  } = $props();

  // folded lessons; the open one always shows its blocks
  let folded = $state<Record<string, boolean>>({});
  const shut = (uid: string) => (folded[uid] ?? uid !== lesson) && uid !== lesson;

  const plain = (s: string) => s.replace(/\$([^$]*)\$/g, '$1').replace(/[*_`#>]/g, '').trim();
  function name(b: Draft['sections'][number]['lessons'][number]['blocks'][number]): string {
    switch (b.type) {
      case 'heading': case 'text': return plain(b.text).slice(0, 60) || (b.type === 'heading' ? 'Empty heading' : 'Empty text');
      case 'table': { const n = Math.max(0, b.rows.length - 1); return `Table, ${n} row${n === 1 ? '' : 's'}`; }
      case 'quiz': return `Quiz, ${b.questions.length} question${b.questions.length === 1 ? '' : 's'}`;
      case 'resource': return b.link?.title || BLOCK_WORDS.resource.label;
      case 'lab': return b.slug || 'Lab';
      case 'paper': return b.paper || BLOCK_WORDS.paper.label;
      default: return `Practice${b.points.length ? `: ${b.points.join(', ')}` : ''}`;
    }
  }

  /* ---- dragging ---- */
  type Drag = { kind: 'section' | 'lesson' | 'block'; uid: string; lesson?: string };
  let drag = $state<Drag | null>(null);
  let over = $state('');
  const find = (uid: string) => {
    for (const [si, s] of draft.sections.entries()) {
      const li = s.lessons.findIndex((l) => l.uid === uid);
      if (li >= 0) return { si, li };
    }
    return null;
  };
  function start(e: DragEvent, d: Drag) {
    drag = d;
    e.dataTransfer?.setData('text/plain', d.uid);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  }
  function allow(e: DragEvent, kind: Drag['kind'] | 'section-end', uid: string, inLesson?: string) {
    if (!drag || drag.uid === uid) return;
    const ok = kind === 'section-end' ? drag.kind === 'lesson' : kind === drag.kind && (kind !== 'block' || drag.lesson === inLesson);
    if (!ok) return;
    e.preventDefault();
    over = `${kind}:${uid}`;
  }
  function drop(e: DragEvent, kind: Drag['kind'] | 'section-end', uid: string) {
    e.preventDefault();
    const d = drag;
    drag = null; over = '';
    if (!d) return;
    if (d.kind === 'section' && kind === 'section') {
      const s = draft.sections, from = s.findIndex((x) => x.uid === d.uid);
      const [moved] = s.splice(from, 1);
      s.splice(s.findIndex((x) => x.uid === uid), 0, moved);
    } else if (d.kind === 'lesson') {
      const at = find(d.uid);
      if (!at) return;
      const [moved] = draft.sections[at.si].lessons.splice(at.li, 1);
      if (kind === 'section-end') draft.sections.find((x) => x.uid === uid)?.lessons.push(moved);
      else { const to = find(uid); if (to) draft.sections[to.si].lessons.splice(to.li, 0, moved); }
    } else if (d.kind === 'block' && d.lesson) {
      const at = find(d.lesson);
      if (!at) return;
      const bs = draft.sections[at.si].lessons[at.li].blocks;
      const from = bs.findIndex((b) => b.uid === d.uid), span = blockSpan(bs, from), target = bs.findIndex((b) => b.uid === uid);
      if (target >= from && target < from + span) return; // into itself
      const moved = bs.splice(from, span);
      bs.splice(bs.findIndex((b) => b.uid === uid), 0, ...moved);
    }
  }
  const end = () => { drag = null; over = ''; };
</script>

<nav class="ly" aria-label="Layers">
  <p class="ly-h">Layers</p>
  <button type="button" class="ly-n ly-course" aria-current={!lesson ? 'true' : undefined} onclick={() => onpick({})}>
    <Icon name="notebook" width="14" height="14" aria-hidden="true" /><span class="ly-t">{draft.title || 'Untitled course'}</span>
  </button>
  <ol class="ly-secs">
    {#each draft.sections as sec, si (sec.uid)}
      <li class={['ly-sec', over === `section:${sec.uid}` && 'is-over']}
        ondragover={(e) => allow(e, 'section', sec.uid)} ondrop={(e) => drop(e, 'section', sec.uid)}>
        <button type="button" class={['ly-n', 'ly-sn', over === `section-end:${sec.uid}` && 'is-over']} draggable="true"
          onclick={() => onpick({})}
          ondragstart={(e) => start(e, { kind: 'section', uid: sec.uid })} ondragend={end}
          ondragover={(e) => { e.stopPropagation(); if (drag?.kind === 'lesson') allow(e, 'section-end', sec.uid); else allow(e, 'section', sec.uid); }}
          ondrop={(e) => { e.stopPropagation(); drop(e, drag?.kind === 'lesson' ? 'section-end' : 'section', sec.uid); }}>
          <span class="ly-num">{si + 1}</span><span class="ly-t">{sec.title || 'Untitled section'}</span>
        </button>
        <ol class="ly-lessons">
          {#each sec.lessons as l (l.uid)}
            {@const w = LESSON_WORDS[lessonKind(l.blocks.map(fileBlock))]}
            {@const depth = blockDepths(l.blocks)}
            <li ondragover={(e) => { e.stopPropagation(); allow(e, 'lesson', l.uid); }} ondrop={(e) => { e.stopPropagation(); drop(e, 'lesson', l.uid); }}>
              <div class={['ly-row', over === `lesson:${l.uid}` && 'is-over']}>
                <button type="button" class="ly-fold" aria-label={shut(l.uid) ? `Show the blocks of ${l.title || 'this lesson'}` : `Hide the blocks of ${l.title || 'this lesson'}`}
                  aria-expanded={!shut(l.uid)} disabled={l.uid === lesson} onclick={() => (folded[l.uid] = !shut(l.uid))}>
                  <Icon name="chevron-down" class={shut(l.uid) ? 'ly-shut' : ''} width="12" height="12" aria-hidden="true" />
                </button>
                <button type="button" class="ly-n" draggable="true" aria-current={l.uid === lesson && !block ? 'true' : undefined}
                  ondragstart={(e) => start(e, { kind: 'lesson', uid: l.uid })} ondragend={end} onclick={() => onpick({ lesson: l.uid })}>
                  <Icon name={w.icon} width="14" height="14" aria-hidden="true" /><span class="ly-t">{l.title || 'Untitled lesson'}</span>
                  {#if hurt.has(l.uid)}<span class="ly-dot" title="Needs fixing"></span><span class="sr">needs fixing</span>{/if}
                </button>
              </div>
              {#if !shut(l.uid)}
                <ol class="ly-blocks">
                  {#each l.blocks as b, bi (b.uid)}
                    <li style:padding-left={`${Math.min(depth[bi], 2) * 14}px`}
                      ondragover={(e) => { e.stopPropagation(); allow(e, 'block', b.uid, l.uid); }} ondrop={(e) => { e.stopPropagation(); drop(e, 'block', b.uid); }}>
                      <button type="button" class={['ly-n', 'ly-b', b.type === 'heading' && 'is-h', over === `block:${b.uid}` && 'is-over']} draggable="true"
                        aria-current={b.uid === block ? 'true' : undefined}
                        ondragstart={(e) => { e.stopPropagation(); start(e, { kind: 'block', uid: b.uid, lesson: l.uid }); }} ondragend={end}
                        onclick={() => onpick({ lesson: l.uid, block: b.uid })}>
                        <Icon name={BLOCK_WORDS[b.type].icon} width="13" height="13" aria-hidden="true" /><span class="ly-t">{name(b)}</span>
                        {#if hurt.has(b.uid)}<span class="ly-dot" title="Needs fixing"></span><span class="sr">needs fixing</span>{/if}
                      </button>
                    </li>
                  {/each}
                </ol>
              {/if}
            </li>
          {/each}
          {#if !sec.lessons.length}<li class="ly-empty">No lessons yet</li>{/if}
        </ol>
      </li>
    {/each}
  </ol>
  <p class="ly-tip">Drag to move. A heading takes what's under it along.</p>
</nav>

<style>
  .ly{display:flex;flex-direction:column;gap:2px;font-size:13px}
  .ly-h{margin:0 0 6px;font:600 10.5px/1.3 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
  ol{margin:0;padding:0;list-style:none}
  .ly-n{display:flex;align-items:center;gap:7px;width:100%;min-width:0;padding:5px 6px;border:0;border-radius:var(--r-sm);background:none;
    color:var(--ink);font:inherit;text-align:left;cursor:pointer}
  .ly-n:hover{background:var(--card-hover)}
  .ly-n:focus-visible,.ly-fold:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
  .ly-n[aria-current]{background:var(--accent-soft);font-weight:600}
  .ly-n :global(svg){flex:none;color:var(--muted)}
  .ly-course{font-weight:650}
  .ly-t{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
  .ly-sec{margin-top:6px;border-radius:var(--r-sm)}
  .ly-sn{cursor:grab;font-weight:600}
  .ly-num{flex:none;width:16px;font:600 11px/1 var(--f-mono);color:var(--muted);text-align:center}
  .ly-lessons{padding-left:8px}
  .ly-row{display:flex;align-items:center;border-radius:var(--r-sm)}
  .ly-fold{flex:none;display:grid;place-items:center;width:18px;height:22px;padding:0;border:0;background:none;color:var(--muted);cursor:pointer;border-radius:var(--r-sm)}
  .ly-fold:disabled{cursor:default;opacity:.5}
  .ly :global(.ly-shut){transform:rotate(-90deg)}
  .ly-blocks{padding-left:26px}
  .ly-b{padding:3px 6px;color:var(--muted)}
  .ly-b.is-h{color:var(--ink);font-weight:600}
  .ly-b[aria-current]{color:var(--ink)}
  .ly-dot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--bad)}
  .is-over{box-shadow:inset 0 2px 0 var(--accent)}
  .ly-empty{padding:4px 30px;color:var(--muted);font-style:italic}
  .ly-tip{margin:10px 0 0;font-size:12px;line-height:1.4;color:var(--muted)}
  [draggable="true"]{-webkit-user-drag:element}
  .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
</style>
