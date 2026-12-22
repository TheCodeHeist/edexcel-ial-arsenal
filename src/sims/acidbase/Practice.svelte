<script lang="ts" module>
  export type { PScore } from '../../components/blocks/practice-shell';
</script>

<script lang="ts">
  /* Practice: generated WCH14 & WCH13 acid–base questions with SVG diagrams and step-by-step working. */
  import { PracticeShell, type PScore } from '../../components/blocks/practice-shell';
  import { newQuestion, TOPICS, TOPIC_NAME, SPEC, type Question, type Topic } from './practice';

  let { score, topic = $bindable('all'), hidden = false }: { score: PScore; topic?: Topic | 'all'; hidden?: boolean } = $props();
</script>

<PracticeShell {score} bind:topic make={newQuestion} names={TOPIC_NAME} topics={TOPICS} spec={SPEC} {hidden} class="ac-practice">
  {#snippet figure(q)}
    {#if q.figure?.kind === 'curve'}
      {@const f = q.figure}
      <svg viewBox="0 0 230 165" class="acfig" role="img" aria-label="Titration curve sketch">
        <line class="ax" x1="28" x2="215" y1="140" y2="140" /><line class="ax" x1="28" x2="28" y1="20" y2="140" />
        <text class="ft" x="8" y="14">pH</text>
        <text class="ft" x="215" y="158" text-anchor="end">V(base) →</text>
        {#if f.kindId === 'wa_sb'}
          <rect x="28" y="42" width="187" height="18" fill="var(--cond)" fill-opacity="0.18" />
          <path class="curve" d="M30 116 Q72 100 115 92 L122 36 Q160 28 210 26" />
          <circle cx="74" cy="99" r="3.5" fill="var(--amph)" />
          <text class="ft" x="46" y="92">pH = pKa</text>
        {:else}
          <path class="curve" d="M30 116 Q80 98 118 82 T210 54" />
        {/if}
      </svg>
    {:else if q.figure?.kind === 'buffer'}
      {@const f = q.figure}
      {@const mx = Math.max(f.ha, f.a, 0.5)}
      <svg viewBox="0 0 230 165" class="acfig" role="img" aria-label="Buffer reservoir bars">
        <line class="ax" x1="30" x2="205" y1="136" y2="136" />
        <rect x="58" y={136 - (f.ha / mx) * 90} width="42" height={(f.ha / mx) * 90} rx="5" fill="var(--amph)" fill-opacity="0.7" />
        <rect x="130" y={136 - (f.a / mx) * 90} width="42" height={(f.a / mx) * 90} rx="5" fill="var(--accent)" fill-opacity="0.7" />
        <text class="ft mid" x="79" y="152">[HA] = {f.ha.toFixed(2)}</text>
        <text class="ft mid" x="151" y="152">[A⁻] = {f.a.toFixed(2)}</text>
      </svg>
    {:else}
      <div class="fig-q">
        <div class="big-glyph">pH</div>
        <small>{TOPIC_NAME[q.topic]}</small>
      </div>
    {/if}
  {/snippet}
</PracticeShell>
