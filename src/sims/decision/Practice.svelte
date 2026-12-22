<script lang="ts" module>
  export type { PScore } from '../../components/blocks/practice-shell';
</script>

<script lang="ts">
  /* Practice: generated D1 questions across all five spec areas, with the working the mark scheme expects. */
  import { PracticeShell, type PScore } from '../../components/blocks/practice-shell';
  import GraphView from './GraphView.svelte';
  import { newQuestion, TOPICS, TOPIC_NAME, SPEC, type Question, type Topic } from './practice';

  let { score, topic = $bindable('all'), hidden = false }: { score: PScore; topic?: Topic | 'all'; hidden?: boolean } = $props();
</script>

<PracticeShell {score} bind:topic make={newQuestion} names={TOPIC_NAME} topics={TOPICS} spec={SPEC} {hidden} class="dec-practice">
  {#snippet figure(q)}
    {#if q.figure?.kind === 'graph'}
      <GraphView g={q.figure.g} small />
    {:else if q.figure?.kind === 'list'}
      <div class="cells figlist">{#each q.figure.items as v, k (k)}<span class="cell sm">{v}</span>{/each}</div>
    {:else if q.figure?.kind === 'table'}
      <div class="mx-wrap"><table class="mx">
        <thead><tr>{#each q.figure.head as h, k (k)}<th>{h}</th>{/each}</tr></thead>
        <tbody>{#each q.figure.rows as row, k (k)}<tr>{#each row as c, j (j)}{#if j === 0}<th>{c}</th>{:else}<td>{c}</td>{/if}{/each}</tr>{/each}</tbody>
      </table></div>
    {:else}
      <p class="why pad">Work it out on paper first, then pick an answer.</p>
    {/if}
  {/snippet}
</PracticeShell>
