<script lang="ts">
  /* Ask pair (design-system/ui/ask-pair.md) for Svelte: "Ask Kernel" calls onask, and the copy button beside it
     copies the same question, worded by prompt, for the student's own AI. AskPair.astro is the plain-HTML twin. */
  import { Button } from '../../ui/button';
  import AskElsewhere from '../../kernel/AskElsewhere.svelte';
  import type { SendAs } from '../../../lib/kernel/handoff';
  import type { KContext } from '../../../lib/kernel/store.svelte';

  let { onask, prompt, context, label = 'Ask Kernel', class: cls = '' }: {
    onask: () => void;
    prompt: (as: SendAs) => string | Promise<string>;
    context?: KContext;
    label?: string;
    class?: string;
  } = $props();
</script>

<span class={['kx-ask-pair', cls]}><Button onclick={onask}>{label}</Button><AskElsewhere {prompt} {context} /></span>
