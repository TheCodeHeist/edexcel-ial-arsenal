# Practice shell (block)

The Practice tab every lab has: pick a topic, answer a generated question from four options, see the verdict, the
working and why, then go on to the next one. Code: `src/components/blocks/practice-shell/`.

It's a **block**, not a primitive: it knows what a practice question is. Eleven labs used to carry their own copy of
this tab. Now each lab passes its question generator and draws only its figure.

## Use it

```svelte
<script lang="ts" module>
  export type { PScore } from '../../components/blocks/practice-shell';
</script>
<script lang="ts">
  import { PracticeShell, type PScore } from '../../components/blocks/practice-shell';
  import { newQuestion, TOPICS, TOPIC_NAME, SPEC, type Topic } from './practice';

  let { score, topic = $bindable('all'), hidden = false }: { score: PScore; topic?: Topic | 'all'; hidden?: boolean } = $props();
</script>

<PracticeShell {score} bind:topic make={newQuestion} names={TOPIC_NAME} topics={TOPICS} spec={SPEC} {hidden} class="xx-practice">
  {#snippet figure(q, picked)}
    {#if q.figure?.kind === 'graph'} … {:else}<p class="why pad">Work it out on paper first.</p>{/if}
  {/snippet}
</PracticeShell>
```

| Prop | What it does |
|---|---|
| `score` | The lab's running score (`right`, `total`, `streak`, `best`, `by` per topic). The lab owns, saves and shows it; the shell adds to it. |
| `topic` | Bindable. `'all'` or one topic. Changing it brings a new question. |
| `make` | The lab's question generator: `(topic) => Question`. A question has `topic`, `prompt`, `options`, `answer`, `working`, `why`, and whatever `figure` the lab draws. |
| `names` | The heading over each question, per topic. |
| `topics`, `spec` | The topic list (`[id, name]` pairs, `'all'` first) and the spec statements under each name. Leave `topics` out for a lab whose topic comes from its own picker (Particle, Star). |
| `figure` | Snippet given the question and the option picked so far (`null` before an answer). |
| `figureLabel`, `class` | The figure panel's label, and the lab's own class for small tweaks. |

For a lab's Kernel tools, the shell exports `kAnswer(option)`, `kNext()` and `kSnapshot()`. Bind it
(`bind:this`) and pass them on, as the Fields and Waves labs do.

## How it looks and behaves

- Wide: topic list, question, figure in three columns. Narrower than 1180px: the list beside the question, the figure
  under it. Narrower than 900px (every phone): one column, and the list becomes a select so the question is on the
  first screen.
- Clicking the topic you're already on gives another question, so the list doubles as "another one".
- After an answer, the right option turns `--good`, a wrong pick turns `--bad` and is struck through, and the
  verdict, the working (`.eq` lines) and why appear with Next question. Before that, Skip.
- Each topic shows its own score (`3/5`) once it has one.

## Don't

- Don't copy the tab's markup into a new lab. Use the shell, and add a prop to it if something is missing.
- Don't restyle the topic list or the options from a lab. Tweak only your figure (and, if you must, the prompt size)
  under your lab's own class.
- Never put an invented answer key in a generator: the answer comes from the maths in `make`, and the working shows it.
