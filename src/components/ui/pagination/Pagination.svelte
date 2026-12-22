<script lang="ts">
  /* Pagination (design-system/ui/pagination.md): numbered pages of results. Previous and Next at the ends, the page
     numbers between (pageList()), and `range` ("21–40 of 400") when there is room. `busy` disables it while a page
     loads. */
  import Button from '../button/Button.svelte';
  import { pageList } from './pages';

  let { page, pages, onpage, label = 'Pages', range, busy = false, class: cls = '' }: {
    page: number;
    pages: number;
    onpage: (n: number) => void;
    label?: string;
    range?: string;
    busy?: boolean;
    class?: string;
  } = $props();
</script>

<nav class={['ui-pagination', cls].filter(Boolean).join(' ')} aria-label={label}>
  <Button disabled={page <= 1 || busy} onclick={() => onpage(page - 1)}>← Previous</Button>
  <span class="ui-pagination-nums">
    {#each pageList(page, pages) as n, i (i)}
      {#if n === '…'}<span class="ui-pagination-gap" aria-hidden="true">…</span>
      {:else}<button type="button" class="ui-pagination-n" aria-current={n === page ? 'page' : undefined} disabled={busy} onclick={() => onpage(n)}>{n}</button>{/if}
    {/each}
  </span>
  {#if range}<span class="ui-pagination-range">{range}</span>{/if}
  <Button disabled={page >= pages || busy} onclick={() => onpage(page + 1)}>Next →</Button>
</nav>
