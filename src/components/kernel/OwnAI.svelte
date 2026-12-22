<script lang="ts">
  /* "Use in your own AI" on a paper, a topic or the question bank: takes those questions to the student's own Claude, ChatGPT or Gemini. This is
     only the button and the card's frame; what's in the card (OwnAICard.svelte) and the PDF maker (ownAi.ts) load when
     it's first pointed at or opened, so a page nobody uses it on pays nothing for it.

     The card is a Popover (ui/popover): beside the button on a wide screen, a bottom sheet on a phone. */
  import { buttonClass } from '../ui/button';
  import * as Popover from '../ui/popover';
  import type { OwnPaper } from '../../lib/kernel/ownAi';

  let { paper }: { paper: OwnPaper } = $props();
  type Card = typeof import('./OwnAICard.svelte').default;
  let Card = $state.raw<Card | null>(null);
  let open = $state(false);
  let failed = $state(false);

  const load = () => import('./OwnAICard.svelte').then((m) => { Card = m.default; failed = false; }, () => { failed = true; });
</script>

<div class="own-ai">
  <Popover.Root bind:open>
    <Popover.Trigger class={buttonClass()} onpointerenter={() => void load()} onclick={() => void load()}>Use in your own AI</Popover.Trigger>
    <Popover.Content class="kx-else-card own-card" label="Use {paper.set ? 'these questions' : 'this paper'} in Claude, ChatGPT or Gemini">
      {#if Card}<Card {paper} close={() => (open = false)} />
      {:else}<p class="kx-cc-msg" role="status">{failed ? 'This couldn’t load. Check your connection and try again.' : 'Getting ready…'}</p>{/if}
    </Popover.Content>
  </Popover.Root>
</div>
