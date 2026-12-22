<script lang="ts" module>
  export type { PScore } from '../../components/blocks/practice-shell';
</script>

<script lang="ts">
  /* Practice: procedural Edexcel M1–M3 exam-style questions with schematic figures and topic links. */
  import { PracticeShell, type PScore } from '../../components/blocks/practice-shell';
  import TopicLinks from './TopicLinks.svelte';
  import {
    newQuestion, TOPICS, TOPIC_NAME, SPEC, TOPIC_SPEC_LINKS,
    type Question, type Topic,
  } from './practice';

  let { score, topic = $bindable('all'), hidden = false }: { score: PScore; topic?: Topic | 'all'; hidden?: boolean } = $props();
</script>

<PracticeShell {score} bind:topic make={newQuestion} names={TOPIC_NAME} topics={TOPICS} spec={SPEC} {hidden} class="mc-practice" figureLabel="Figure & topic links">
  {#snippet figure(q)}
    {#if q.figure?.kind === 'slope'}
      {@const f = q.figure}
      {@const rad = (f.theta * Math.PI) / 180}
      {@const topY = 160 - 210 * Math.tan(rad)}
      <svg class="mc-svg" viewBox="0 0 340 190" role="img" aria-label="Inclined plane sketch">
        <polygon class="surface" points={`50,160 280,160 280,${Math.max(25, topY).toFixed(1)}`} />
        <text class="tick-t" x="108" y="150">{f.theta}° · μ={f.mu}</text>
        <text class="tick-t" x="168" y="34" text-anchor="middle">{f.mass} kg {f.pull > 0 ? `(pull ${f.pull} N)` : ''}</text>
      </svg>
    {:else if q.figure?.kind === 'pulley'}
      {@const f = q.figure}
      <svg class="mc-svg" viewBox="0 0 340 190" role="img" aria-label="Pulley sketch">
        {#if f.setup === 'atwood'}
          <line class="axis" x1="110" y1="22" x2="230" y2="22" />
          <circle cx="170" cy="48" r="14" fill="var(--surf)" stroke="var(--ink)" stroke-width="2" />
          <line class="string" x1="156" y1="48" x2="156" y2="115" />
          <line class="string" x1="184" y1="48" x2="184" y2="128" />
          <rect class="block" x="140" y="115" width="32" height="24" rx="3" />
          <rect class="mass2" x="168" y="128" width="32" height="24" rx="3" />
          <text class="tick-t" x="128" y="132" text-anchor="end">{f.m1}kg</text>
          <text class="tick-t" x="210" y="144">{f.m2}kg</text>
        {:else}
          <rect class="surface" x="50" y="74" width="160" height="22" />
          <circle cx="216" cy="68" r="12" fill="var(--surf)" stroke="var(--ink)" stroke-width="2" />
          <line class="string" x1="115" y1="68" x2="216" y2="56" />
          <line class="string" x1="228" y1="68" x2="228" y2="128" />
          <rect class="block" x="85" y="50" width="34" height="24" rx="3" />
          <rect class="mass2" x="214" y="128" width="28" height="24" rx="3" />
          <text class="tick-t" x="102" y="42" text-anchor="middle">{f.m1}kg</text>
          <text class="tick-t" x="252" y="144">{f.m2}kg</text>
        {/if}
      </svg>
    {:else if q.figure?.kind === 'circle'}
      {@const f = q.figure}
      <svg class="mc-svg" viewBox="0 0 340 180" role="img" aria-label="Vertical circle sketch">
        <circle class="orbit" cx="170" cy="90" r="62" />
        <line x1="170" y1="90" x2="170" y2="152" stroke="var(--ink)" stroke-width={f.support === 'rod' ? 3.5 : 2} />
        <circle cx="170" cy="90" r="4" fill="var(--ink)" />
        <circle cx="170" cy="152" r="8" fill="var(--accent)" />
        <text class="tick-t" x="184" y="156">u ≥ √({f.uSqFactor}gr) ({f.support})</text>
      </svg>
    {:else if q.figure?.kind === 'table'}
      <div class="mx-wrap">
        <table class="mx">
          <thead><tr>{#each q.figure.head as h, i (i)}<th>{h}</th>{/each}</tr></thead>
          <tbody>
            {#each q.figure.rows as row, i (i)}
              <tr>{#each row as cell, j (j)}{#if j === 0}<th>{cell}</th>{:else}<td>{cell}</td>{/if}{/each}</tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="why pad">Draw a clear force diagram (g = 9.8 m s⁻²) before choosing an option.</p>
    {/if}

    <TopicLinks items={TOPIC_SPEC_LINKS[q.topic]} />
  {/snippet}
</PracticeShell>
