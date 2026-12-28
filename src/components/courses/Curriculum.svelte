<script lang="ts" module>
  export interface CurriculumLesson { key: string; title: string; href: string; label: string; icon: 'play' | 'notebook' | 'quiz' | 'flask' | 'pencil' | 'paper'; minutes?: number }
  export interface CurriculumSection { title: string; lessons: CurriculumLesson[] }
</script>

<script lang="ts">
  /* A course's contents: its sections, each a fold of lessons, with a tick on every lesson the student has finished.
     The same list sits on the course's page (every section open) and beside a lesson (only the current section open,
     the current lesson marked). Ticks come from progress.svelte.ts, so they change as soon as a lesson is finished. */
  import { Collapsible } from '../ui/collapsible';
  import { Icon } from '../ui/icon';
  import { isDone, doneOf } from './progress.svelte';

  let { subject, sections, current, open = false }: {
    subject: string;
    sections: CurriculumSection[];
    /** the key of the lesson on screen */
    current?: string;
    /** open every section (the course page); otherwise only the current one */
    open?: boolean;
  } = $props();
</script>

<ol class="cc">
  {#each sections as sec, i (i)}
    {@const n = doneOf(subject, sec.lessons.map((l) => l.key))}
    <li class="cc-sec">
      <Collapsible open={open || sec.lessons.some((l) => l.key === current)}>
        {#snippet trigger()}
          <span class="cc-sh"><span class="cc-si">Section {i + 1}</span><span class="cc-st">{sec.title}</span></span>
          <span class="cc-sn">{n}/{sec.lessons.length}</span>
        {/snippet}
        <ol class="cc-ls">
          {#each sec.lessons as l (l.key)}
            {@const done = isDone(subject, l.key)}
            <li>
              <a class={['cc-l', { on: l.key === current, done }]} href={l.href} aria-current={l.key === current ? 'page' : undefined}>
                <span class="cc-tick" aria-hidden="true">{#if done}<Icon name="check" />{/if}</span>
                <span class="cc-lt">{l.title}<span class="sr-only">{done ? ' (done)' : ''}</span></span>
                <span class="cc-meta"><Icon name={l.icon} /><span>{l.label}{l.minutes ? ` · ${l.minutes} min` : ''}</span></span>
              </a>
            </li>
          {/each}
        </ol>
      </Collapsible>
    </li>
  {/each}
</ol>

<style>
  .cc{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}
  .cc-sec+.cc-sec{border-top:1px solid var(--hair)}
  .cc-sec :global(.ui-collapsible>summary){width:auto;padding:12px 2px;gap:12px}
  .cc-sh{display:flex;flex-direction:column;flex:1;min-width:0;gap:2px}
  .cc-si{font:600 11px/1.3 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
  .cc-st{font-size:14.5px;line-height:1.35}
  .cc-sn{flex:none;font:600 11.5px/1 var(--f-mono);color:var(--muted);font-weight:500}
  .cc-ls{display:flex;flex-direction:column;gap:2px;margin:0 0 10px;padding:0;list-style:none}
  .cc-l{display:grid;grid-template-columns:22px 1fr;gap:2px 10px;align-items:start;padding:8px 8px;border-radius:var(--r-md);color:var(--ink);text-decoration:none}
  .cc-tick{grid-row:span 2;display:grid;place-items:center;width:20px;height:20px;margin-top:1px;border:1.5px solid color-mix(in srgb,var(--muted) 70%,transparent);border-radius:999px}
  .cc-tick :global(svg){width:13px;height:13px}
  .cc-l.done .cc-tick{background:var(--good);border-color:var(--good);color:var(--canvas)}
  .cc-lt{font-size:14px;line-height:1.35}
  .cc-meta{display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--muted)}
  .cc-meta :global(svg){width:14px;height:14px}
  .cc-l.on{background:color-mix(in srgb,var(--hue) 12%,transparent)}
  .cc-l.on .cc-lt{font-weight:650;color:var(--hue-ink)}
  @media (hover:hover){ .cc-l:not(.on):hover{background:var(--card-hover)} }
  .cc-l:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
</style>
