<script lang="ts" module>
  export type { PScore } from '../../components/blocks/practice-shell';
</script>

<script lang="ts">
  /* Practice: generated WCH12/WCH14 energetics & entropy questions with SVG figures and step-by-step working. */
  import { PracticeShell, type PScore } from '../../components/blocks/practice-shell';
  import { newQuestion, TOPICS, TOPIC_NAME, SPEC, type Question, type Topic } from './practice';

  let { score, topic = $bindable('all'), hidden = false }: { score: PScore; topic?: Topic | 'all'; hidden?: boolean } = $props();
</script>

<PracticeShell {score} bind:topic make={newQuestion} names={TOPIC_NAME} topics={TOPICS} spec={SPEC} {hidden} class="en-practice">
  {#snippet figure(q)}
    {#if q.figure?.kind === 'cooling'}
      <svg viewBox="0 0 230 165" class="enfig" role="img" aria-label="Cooling curve sketch">
        <line class="ax" x1="28" x2="215" y1="140" y2="140" /><line class="ax" x1="28" x2="28" y1="20" y2="140" />
        <text class="ft" x="6" y="14">T / °C</text>
        <text class="ft" x="215" y="158" text-anchor="end">time / min</text>
        <line x1="94" x2="94" y1="26" y2="140" stroke="var(--amph)" stroke-dasharray="3 3" />
        <path class="curve" d="M36 116 L84 116 M112 50 L205 76" />
        <line x1="94" y1="45" x2="205" y2="76" stroke="var(--redox)" stroke-width="1.8" stroke-dasharray="4 3" />
        <line x1="94" y1="116" x2="94" y2="45" stroke="var(--redox)" stroke-width="2" />
        <text class="ft" x="98" y="84" fill="var(--redox)">ΔT</text>
      </svg>
    {:else if q.figure?.kind === 'hess'}
      {@const f = q.figure}
      <svg viewBox="0 0 230 165" class="enfig" role="img" aria-label="Hess cycle triangle">
        <defs>
          <marker id="en-arr-acc" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0 1 L9 5 L0 9 Z" fill="var(--accent)" />
          </marker>
          <marker id="en-arr-mut" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0 1 L9 5 L0 9 Z" fill="var(--muted)" />
          </marker>
        </defs>
        <rect x="12" y="20" width="66" height="28" rx="6" fill="var(--solid)" stroke="var(--line)" />
        <text class="ft mid" x="45" y="38">Reactants</text>
        <rect x="152" y="20" width="66" height="28" rx="6" fill="var(--solid)" stroke="var(--line)" />
        <text class="ft mid" x="185" y="38">Products</text>
        <rect x="65" y="124" width="100" height="28" rx="6" fill="var(--solid)" stroke="var(--line)" />
        <text class="ft mid" x="115" y="142">{f.dir === 'up' ? 'Elements' : 'CO₂ + H₂O'}</text>
        <line x1="80" y1="34" x2="147" y2="34" stroke="var(--accent)" stroke-width="2" marker-end="url(#en-arr-acc)" />
        {#if f.dir === 'up'}
          <line x1="95" y1="120" x2="50" y2="53" stroke="var(--muted)" stroke-width="1.8" marker-end="url(#en-arr-mut)" />
          <line x1="135" y1="120" x2="180" y2="53" stroke="var(--muted)" stroke-width="1.8" marker-end="url(#en-arr-mut)" />
        {:else}
          <line x1="48" y1="50" x2="93" y2="117" stroke="var(--muted)" stroke-width="1.8" marker-end="url(#en-arr-mut)" />
          <line x1="182" y1="50" x2="137" y2="117" stroke="var(--muted)" stroke-width="1.8" marker-end="url(#en-arr-mut)" />
        {/if}
        <text class="ft mid" x="115" y="27">ΔrH = ?</text>
        <text class="ft" x="20" y="96">{f.dh1}</text>
        <text class="ft" x="172" y="96">{f.dh2}</text>
      </svg>
    {:else if q.figure?.kind === 'dg'}
      {@const f = q.figure}
      <svg viewBox="0 0 230 165" class="enfig" role="img" aria-label="ΔG against T">
        <line class="ax" x1="28" x2="215" y1="84" y2="84" stroke-dasharray="4 3" />
        <line class="ax" x1="28" x2="28" y1="20" y2="144" />
        <text class="ft" x="6" y="14">ΔG</text>
        <text class="ft" x="215" y="158" text-anchor="end">T / K</text>
        <line x1="34" y1={f.dh > 0 ? 34 : 132} x2="208" y2={f.ds > 0 ? 132 : 34} stroke="var(--accent)" stroke-width="2.5" />
        <text class="ft" x="150" y="78">ΔG = 0</text>
      </svg>
    {:else}
      <div class="fig-q">
        <div class="big-glyph">ΔH</div>
        <small>{TOPIC_NAME[q.topic]}</small>
      </div>
    {/if}
  {/snippet}
</PracticeShell>
