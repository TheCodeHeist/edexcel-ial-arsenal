<script lang="ts" module>
  export type { PScore } from '../../components/blocks/practice-shell';
</script>

<script lang="ts">
  /* Practice: generated WPH14 / WPH15 fields exam-style questions with SVG figures and step-by-step working. */
  import { PracticeShell, type PScore } from '../../components/blocks/practice-shell';
  import { newQuestion, TOPICS, TOPIC_NAME, SPEC, type Question, type Topic } from './practice';

  let { score, topic = $bindable('all'), hidden = false }: { score: PScore; topic?: Topic | 'all'; hidden?: boolean } = $props();

  /* Kernel's tools answer and move on through the shell, the same way a student would. */
  let shell = $state<{ kAnswer(o: string): void; kNext(): void; kSnapshot(): { q: Question; picked: string | null; ok: boolean } }>();
  export function kAnswer(o: string) { shell?.kAnswer(o); }
  export function kNext() { shell?.kNext(); }
  export function kSnapshot() { return shell!.kSnapshot(); }
</script>

<PracticeShell bind:this={shell} {score} bind:topic make={newQuestion} names={TOPIC_NAME} topics={TOPICS} spec={SPEC} {hidden} class="fl-practice">
  {#snippet figure(q)}
    {#if q.figure?.kind === 'plates'}
      {@const f = q.figure}
      <svg viewBox="0 0 230 165" class="flfig" role="img" aria-label="Parallel plates">
        <defs>
          <marker id="fl-arr" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0 1 L9 5 L0 9 Z" fill="var(--accent)" />
          </marker>
        </defs>
        <rect x="35" y="28" width="160" height="8" rx="2" fill="var(--redox)" />
        <rect x="35" y="128" width="160" height="8" rx="2" fill="var(--accent)" />
        <text class="ft mid" x="115" y="20">+{f.v} V</text>
        <text class="ft mid" x="115" y="152">0 V (d = {f.d} cm)</text>
        {#each [60, 95, 130, 165] as x (x)}
          <line x1={x} y1="40" x2={x} y2="122" stroke="var(--accent)" stroke-width="1.6" stroke-dasharray="3 3" marker-end="url(#fl-arr)" />
        {/each}
      </svg>
    {:else if q.figure?.kind === 'orbit'}
      {@const f = q.figure}
      <svg viewBox="0 0 230 165" class="flfig" role="img" aria-label="Circular magnetic track">
        <circle cx="115" cy="82" r="48" fill="none" stroke="var(--accent)" stroke-width="2.4" />
        <circle cx="163" cy="82" r="5" fill="var(--amph)" />
        <line x1="163" y1="82" x2="128" y2="82" stroke="var(--good)" stroke-width="2.2" />
        <line x1="163" y1="82" x2="163" y2="48" stroke="var(--amph)" stroke-width="2.2" />
        <text class="ft mid" x="115" y="150">{f.rText}</text>
      </svg>
    {:else if q.figure?.kind === 'flux'}
      {@const cosPath = Array.from({ length: 49 }, (_, i) => {
        const u = i / 48, ph = u * Math.PI * 2;
        return `${i ? 'L' : 'M'}${(24 + u * 188).toFixed(1)} ${(84 - Math.cos(ph) * 46).toFixed(1)}`;
      }).join(' ')}
      {@const sinPath = Array.from({ length: 49 }, (_, i) => {
        const u = i / 48, ph = u * Math.PI * 2;
        return `${i ? 'L' : 'M'}${(24 + u * 188).toFixed(1)} ${(84 - Math.sin(ph) * 46).toFixed(1)}`;
      }).join(' ')}
      <svg viewBox="0 0 230 165" class="flfig" role="img" aria-label="Flux linkage and emf waveforms over one cycle">
        <line class="ax" x1="24" x2="215" y1="84" y2="84" /><line class="ax" x1="24" x2="24" y1="22" y2="146" />
        <text class="ft" x="8" y="15">NΦ / ε</text>
        <text class="ft" x="215" y="158" text-anchor="end">0 → 2π</text>
        <text class="ft" x="150" y="20" fill="var(--accent)">— NΦ</text>
        <text class="ft" x="184" y="20" fill="var(--redox)">-- ε</text>
        <path fill="none" stroke="var(--accent)" stroke-width="2.2" d={cosPath} />
        <path fill="none" stroke="var(--redox)" stroke-width="2.2" stroke-dasharray="4 3" d={sinPath} />
      </svg>
    {:else if q.figure?.kind === 'invsq'}
      <svg viewBox="0 0 230 165" class="flfig" role="img" aria-label="Inverse square law curve">
        <line class="ax" x1="28" x2="215" y1="140" y2="140" /><line class="ax" x1="28" x2="28" y1="20" y2="140" />
        <text class="ft" x="8" y="14">E or g</text>
        <text class="ft" x="215" y="158" text-anchor="end">r →</text>
        <path class="curve" d="M44 28 Q68 112 208 134" />
      </svg>
    {:else}
      <div class="fig-q">
        <div class="big-glyph">F</div>
        <small>{TOPIC_NAME[q.topic]}</small>
      </div>
    {/if}
  {/snippet}
</PracticeShell>
