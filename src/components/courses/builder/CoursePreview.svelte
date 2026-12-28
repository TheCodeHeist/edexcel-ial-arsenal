<script lang="ts">
  /* The course builder's preview: the draft as students will meet it, section by section, each lesson opening to
     its blocks in order (headings, the words with their maths drawn, tables, the video or notes, the quiz to try). It's drawn in the browser
     with the same renderer the course pages use at build time (lessonText.ts), loaded when the preview first opens.
     Trying the quiz here doesn't tick anything in the writer's own progress. */
  import { Collapsible } from '../../ui/collapsible';
  import { Icon } from '../../ui/icon';
  import { Badge } from '../../ui/badge';
  import CourseQuiz from '../CourseQuiz.svelte';
  import { LESSON_WORDS } from './words';
  import type { BuilderData } from './draft.svelte';
  import { lessonKind, type Block, type CourseFile } from '../../../lib/papers/courseRules';

  let { file, data, unit, only }: {
    file: CourseFile;
    data: BuilderData;
    unit: string;
    /** one lesson's id: show just that lesson, open (the course studio's side pane) */
    only?: string;
  } = $props();

  let lib = $state<typeof import('../../../lib/papers/lessonText') | null>(null);
  $effect(() => { import('../../../lib/papers/lessonText').then((m) => (lib = m)); });

  const short = $derived(new Map(data.units.find((u) => u.code === unit)?.groups.flatMap((g) => g.points.map((p) => [p.id, p.short] as const)) ?? []));
  const minutes = $derived(file.sections.flatMap((s) => s.lessons).reduce((n, l) => n + (l.minutes ?? 0), 0));
  const quiz = (l: Block & { type: 'quiz' }) => lib ? l.questions.map((x) => ({
    q: lib!.renderLessonText(x.q), answer: x.answer, why: x.why ? lib!.renderLessonText(x.why) : undefined,
    options: x.options.map((o) => ({ html: lib!.renderLessonLine(o), text: o })),
  })) : [];
</script>

<article class="cp">
  {#if !only}
  <p class="cp-eye">{unit} · Revision course · preview</p>
  <h2 class="cp-t">{file.title || 'Untitled course'}</h2>
  {#if file.intro}<p class="cp-intro">{file.intro}</p>{/if}
  <p class="cp-facts">{file.sections.reduce((n, s) => n + s.lessons.length, 0)} lessons{minutes ? ` · about ${minutes} minutes` : ''}{file.by?.length ? ` · by ${file.by.map((c) => c.name).join(', ')}` : ''}</p>
  {/if}

  {#each file.sections as sec, si (si)}
    {#if !only || sec.lessons.some((l) => l.id === only)}
    <section class="cp-sec" aria-label={sec.title || `Section ${si + 1}`}>
      {#if !only}<h3>{si + 1}. {sec.title || 'Untitled section'}</h3>{/if}
      {#each sec.lessons.filter((l) => !only || l.id === only) as l (l.id)}
        <Collapsible variant="box" class="cp-l" open={!!only}>
          {#snippet trigger()}
            {@const w = LESSON_WORDS[lessonKind(l.blocks)]}
            <Icon name={w.icon} width="16" height="16" aria-hidden="true" />
            <span class="cp-lt">{l.title || 'Untitled lesson'}</span>
            <span class="cp-lm">{w.label}{l.minutes ? ` · ${l.minutes} min` : ''}</span>
          {/snippet}
          <div class="cp-body">
            {#if l.source === 'ai'}<Badge tone="warn">AI draft</Badge>{/if}
            {#each l.blocks as b, bi (bi)}
              {#if b.type === 'heading'}
                {#if lib && b.text.trim()}<svelte:element this={b.level === 3 ? 'h5' : 'h4'} class="cp-h">{@html lib.renderLessonLine(b.text)}</svelte:element>
                {:else}<p class="cp-note">An empty heading.</p>{/if}
              {:else if b.type === 'text'}
                {#if lib && b.text.trim()}<div class="cp-md">{@html lib.renderLessonText(b.text)}</div>
                {:else}<p class="cp-note">No words yet.</p>{/if}
              {:else if b.type === 'table'}
                {#if lib && b.rows.length}
                  <div class="ui-table-wrap"><table class="ui-table">
                    <thead><tr>{#each b.rows[0] as c, k (k)}<th scope="col">{@html lib.renderLessonLine(c)}</th>{/each}</tr></thead>
                    <tbody>{#each b.rows.slice(1) as r, ri (ri)}<tr>{#each r as c, k (k)}<td>{@html lib.renderLessonLine(c)}</td>{/each}</tr>{/each}</tbody>
                  </table></div>
                {/if}
              {:else if b.type === 'resource'}
                {@const r = b.resource ? data.resources.find((x) => x.id === b.resource) : undefined}
                {#if r}<p><b>{r.title}</b>, by {r.creator}</p>
                {:else if b.link}<p><b>{b.link.title || 'Your link'}</b>{b.link.creator ? `, by ${b.link.creator}` : ''}</p><p class="cp-note">{b.link.url}</p>
                {:else}<p class="cp-note">No video or notes picked yet.</p>{/if}
              {:else if b.type === 'quiz'}
                {#if lib}{#key JSON.stringify(b.questions)}<CourseQuiz subject={data.subject} lesson="preview" questions={quiz(b)} preview />{/key}{/if}
              {:else if b.type === 'lab'}
                {@const t = data.labs.find((x) => x.slug === b.slug)}
                <p>{t ? `Opens ${t.title}${b.tab ? `, on the ${b.tab} tab` : ''}.` : 'No lab picked yet.'}</p>
              {:else if b.type === 'paper'}
                {@const p = data.papers.find((x) => x.id === b.paper)}
                <p>{p ? `The ${p.name}, to sit, then ${p.whole ? `${p.whole === 1 ? 'a video' : `${p.whole} videos`} on the whole paper and ` : ''}its ${p.questions} questions${p.videos ? ` (${p.videos} with videos)` : ''}.` : 'No past paper picked yet.'}</p>
              {:else}
                <p>Past-paper questions and a mock on {b.points.length ? b.points.join(', ') : 'the spec points you pick'}.</p>
              {/if}
            {/each}
            {#if l.points?.length}
              <p class="cp-pts">{#each l.points as p (p)}<Badge>{p} {short.get(p) ?? ''}</Badge>{/each}</p>
            {/if}
          </div>
        </Collapsible>
      {/each}
    </section>
    {/if}
  {/each}
</article>

<style>
  .cp{display:flex;flex-direction:column;gap:10px}
  .cp-eye{margin:0;font:600 11px/1.3 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
  .cp-t{margin:0;font-size:26px;line-height:1.2}
  .cp-intro{margin:0;font-size:15px;line-height:1.55}
  .cp-facts,.cp-note{margin:0;font-size:13px;color:var(--muted);overflow-wrap:anywhere}
  .cp-sec{display:flex;flex-direction:column;gap:8px;margin-top:12px}
  .cp-sec h3{margin:0;font-size:16px}
  .cp-lt{flex:1;min-width:0}
  .cp-lm{font:500 12px/1.3 var(--f-mono);color:var(--muted)}
  .cp-body{display:flex;flex-direction:column;gap:10px;padding:12px 14px;font-size:14.5px;line-height:1.6}
  .cp-body p{margin:0}
  .cp-md{overflow-x:auto}
  .cp-h{margin:6px 0 0;font-size:16px;line-height:1.3}
  h5.cp-h{font-size:14.5px}
  .cp-md :global(p){margin:0 0 .7em}
  .cp-pts{display:flex;flex-wrap:wrap;gap:6px}
</style>
