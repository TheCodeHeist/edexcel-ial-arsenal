<script lang="ts">
  /* One row of the question list (design-system/ui/question-list.md): a question (kind q), one of its parts (p) or a
     topic's question part (tp). The end of the row shows the score once it's marked, otherwise a dot for an answer
     written and the marks. twisty draws the arrow of a question with parts; expanded turns it. children go between
     the name and the end (a star, a "checking" note, a unit code). Other attributes (data-q) go on the button. */
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { Icon } from '../../ui/icon';

  let { kind, name, nameSr, on = false, pending = false, twisty = false, expanded, marks, got, max, answered, noMs = false, children, ...rest }:
    Omit<HTMLButtonAttributes, 'children'> & {
      kind: 'q' | 'p' | 'tp';
      name: string;
      /** read after the name: " of question 3" */
      nameSr?: string;
      on?: boolean;
      pending?: boolean;
      twisty?: boolean;
      expanded?: boolean;
      marks: number;
      /** the marks given, once marked (with max) */
      got?: number;
      max?: number;
      /** an answer is written for all of it, or for some parts */
      answered?: 'all' | 'some';
      noMs?: boolean;
      children?: Snippet;
    } = $props();
</script>

<button type="button" class={['qt-row', `qt-${kind}`, { on, pending }]} aria-current={on ? 'true' : undefined}
  aria-expanded={twisty ? expanded : undefined} {...rest}>
  {#if kind === 'q'}<span class="qt-tw" aria-hidden="true">{#if twisty}<Icon name="chevron-right" bare class={{ down: expanded }} />{/if}</span>{/if}
  <span class="qt-name">{name}{#if nameSr}<span class="sr-only">{nameSr}</span>{/if}</span>
  {@render children?.()}
  <span class="qt-end">
    {#if got !== undefined && max !== undefined}<span class="qt-score" class:full={got === max}>{got}/{max}</span>
    {:else}{#if noMs}<i class="pp-dot" title="No mark scheme yet"><span class="sr-only"> (no mark scheme yet)</span></i>{/if}{#if answered}<i class="qt-dot" class:all={answered === 'all'} title={answered === 'all' ? 'Answered' : 'Partly answered'}><span class="sr-only">{answered === 'all' ? ' answered' : ' partly answered'}</span></i>{/if}<span class="qt-m">{marks}m</span>{/if}
  </span>
</button>
