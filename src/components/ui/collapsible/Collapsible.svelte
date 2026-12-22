<script lang="ts">
  /* Collapsible (design-system/ui/collapsible.md): a header that shows or hides what is under it, on the browser's
     own <details>, so it works without JavaScript and in find-in-page. `title` for plain words, or the `trigger`
     snippet for a richer header. `name` makes an accordion of the ones that share it. */
  import type { Snippet } from 'svelte';
  import { collapsibleClass, type CollapsibleVariant } from './variants';

  let { title, trigger, open = $bindable(false), name, variant = 'plain', class: cls = '', children }: {
    title?: string;
    trigger?: Snippet;
    open?: boolean;
    name?: string;
    variant?: CollapsibleVariant;
    class?: string;
    children: Snippet;
  } = $props();
</script>

<details class={collapsibleClass({ variant, class: cls })} bind:open {name}>
  <summary>{#if trigger}{@render trigger()}{:else}{title}{/if}</summary>
  {@render children()}
</details>
