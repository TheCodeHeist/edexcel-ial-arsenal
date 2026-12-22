<script lang="ts">
  /* Item (design-system/ui/item.md): one row of a list, a link with a short code before its text and a count after
     it (a spec point and its question parts). With no href it is a plain row drawn as "nothing here yet". */
  let { href, lead, text, count, noun, title, class: cls = '' }: {
    href?: string;
    /** the short code before the text: "2.14" */
    lead?: string;
    text: string;
    count?: number;
    /** read after the count by screen readers: (n) => n === 1 ? 'part' : 'parts' */
    noun?: (n: number) => string;
    /** the full text, shown as a tooltip */
    title?: string;
    class?: string;
  } = $props();
</script>

{#snippet inner()}
  {#if lead}<span class="tp-id">{lead}</span>{/if}
  <span class="tp-short">{text}</span>
  {#if count !== undefined}<span class="tp-n">{count}{#if noun}<span class="sr-only"> {noun(count)}</span>{/if}</span>{/if}
{/snippet}

{#if href}
  <a class={['tp-row', cls]} {href} {title}>{@render inner()}</a>
{:else}
  <span class={['tp-row none', cls]} {title}>{@render inner()}</span>
{/if}
