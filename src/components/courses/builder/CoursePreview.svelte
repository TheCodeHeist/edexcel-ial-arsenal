<script lang="ts">
  /* The course builder's preview: the draft as students will meet it, section by section, each lesson opening to
     what it shows (the video or notes, the words with their maths drawn, the quiz to try). It's drawn in the browser
     with the same renderer the course pages use at build time (lessonText.ts), loaded when the preview first opens.
     Trying the quiz here doesn't tick anything in the writer's own progress. */
  import { Collapsible } from '../../ui/collapsible';
  import { Icon } from '../../ui/icon';
  import { Badge } from '../../ui/badge';
  import CourseQuiz from '../CourseQuiz.svelte';
  import { TYPE_WORDS } from './words';
  import type { BuilderData } from './draft.svelte';
  import type { CourseFile, LessonFile } from '../../../lib/papers/courseRules';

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
  const quiz = (l: LessonFile & { type: 'quiz' }) => lib ? l.questions.map((x) => ({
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
            <Icon name={TYPE_WORDS[l.type].icon} width="16" height="16" aria-hidden="true" />
            <span class="cp-lt">{l.title || 'Untitled lesson'}</span>
            <span class="cp-lm">{TYPE_WORDS[l.type].label}{l.minutes ? ` · ${l.minutes} min` : ''}</span>
          {/snippet}
          <div class="cp-body">
            {#if l.type === 'resource'}
              {@const r = l.resource ? data.resources.find((x) => x.id === l.resource) : undefined}
              {#if r}<p><b>{r.title}</b>, by {r.creator}</p>
              {:else if l.link}<p><b>{l.link.title || 'Your link'}</b>{l.link.creator ? `, by ${l.link.creator}` : ''}</p><p class="cp-note">{l.link.url}</p>
              {:else}<p class="cp-note">No video or notes picked yet.</p>{/if}
            {:else if l.type === 'article'}
              {#if 'source' in l && l.source === 'ai'}<Badge tone="warn">AI draft</Badge>{/if}
              {#if lib && l.text.trim()}<div class="cp-md">{@html lib.renderLessonText(l.text)}</div>
              {:else}<p class="cp-note">No words yet.</p>{/if}
            {:else if l.type === 'quiz'}
              {#if lib}{#key JSON.stringify(l.questions)}<CourseQuiz subject={data.subject} lesson="preview" questions={quiz(l)} preview />{/key}{/if}
            {:else if l.type === 'lab'}
              {@const t = data.labs.find((x) => x.slug === l.slug)}
              <p>{t ? `Opens ${t.title}${l.tab ? `, on the ${l.tab} tab` : ''}.` : 'No lab picked yet.'}</p>
              {#if lib && l.text?.trim()}<div class="cp-md">{@html lib.renderLessonText(l.text)}</div>{/if}
            {:else}
              <p>Past-paper questions and a mock on the spec points below.</p>
            {/if}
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
  .cp-md :global(p){margin:0 0 .7em}
  .cp-pts{display:flex;flex-wrap:wrap;gap:6px}
</style>
