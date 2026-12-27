<script lang="ts">
  /* A quiz's questions: each with its options, the right one picked with a tap, and an optional reason. Maths goes
     between dollar signs, as everywhere in a course. 2 to 5 options a question, as the rules ask (courseRules.ts). */
  import { Button } from '../../ui/button';
  import { Input } from '../../ui/input';
  import * as RadioGroup from '../../ui/radio-group';
  import WrittenField from './WrittenField.svelte';
  import { blankQuestion } from './draft.svelte';
  import type { QuizQuestion } from '../../../lib/papers/courseRules';

  let { questions = $bindable() }: { questions: QuizQuestion[] } = $props();
  const L = 'ABCDE';
</script>

<ol class="qe">
  {#each questions as q, i (i)}
    <li class="qe-q">
      <div class="qe-h">
        <b>Question {i + 1}</b>
        {#if questions.length > 1}<Button size="sm" onclick={() => questions.splice(i, 1)}>Remove</Button>{/if}
      </div>
      <WrittenField bind:value={q.q} label="Question" rows={2} />
      <p class="qe-hint">Options: tap the letter of the right one.</p>
      <RadioGroup.Root label={`Right answer to question ${i + 1}`} value={q.answer >= 0 ? L[q.answer] : undefined} onValueChange={(v) => (q.answer = v ? L.indexOf(v) : -1)}>
        <div class="qe-os">
          {#each q.options as _, k (k)}
            <div class="qe-o">
              <RadioGroup.Item value={L[k]} tone={q.answer === k ? 'good' : undefined} aria-label={`${L[k]} is the right answer`}>{L[k]}</RadioGroup.Item>
              <Input bind:value={q.options[k]} aria-label={`Option ${L[k]}`} placeholder={`Option ${L[k]}`} />
              {#if q.options.length > 2}
                <Button size="sm" aria-label={`Remove option ${L[k]}`} onclick={() => { q.options.splice(k, 1); if (q.answer === k) q.answer = -1; else if (q.answer > k) q.answer--; }}>×</Button>
              {/if}
            </div>
          {/each}
        </div>
      </RadioGroup.Root>
      {#if q.options.length < 5}<Button size="sm" onclick={() => q.options.push('')}>Add an option</Button>{/if}
      <WrittenField bind:value={q.why} label="Why it's right (optional, but it helps)" rows={2} />
    </li>
  {/each}
</ol>
<Button onclick={() => questions.push(blankQuestion())}>Add a question</Button>

<style>
  .qe{display:flex;flex-direction:column;gap:18px;margin:0 0 12px;padding:0;list-style:none}
  .qe-q{display:flex;flex-direction:column;gap:10px;padding:12px;border:1px solid var(--hair);border-radius:var(--r-md)}
  .qe-h{display:flex;align-items:center;justify-content:space-between;gap:8px}
  .qe-hint{margin:0;font-size:12.5px;color:var(--muted)}
  .qe-os{display:flex;flex-direction:column;gap:8px}
  .qe-o{display:flex;align-items:center;gap:8px}
  .qe-o :global(.ui-input),.qe-o :global(input){flex:1;min-width:0}
</style>
