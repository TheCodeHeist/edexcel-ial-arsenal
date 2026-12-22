<script lang="ts">
  /* Pagination steps (design-system/ui/pagination.md): the big Previous / Next pair under a question shown one at a
     time (a paper, a topic page, a bank result, a mock), each naming where it goes. Leave `prev` or `next` out at an
     end; `end` fills the place of Next on the last one (a mock's "Mark my answers"). */
  import type { Snippet } from 'svelte';

  let { label, prev, next, onprev, onnext, busy = false, end }: {
    label: string;
    prev?: string;
    next?: string;
    onprev?: () => void;
    onnext?: () => void;
    busy?: boolean;
    end?: Snippet;
  } = $props();
</script>

<nav class="pq-pager" aria-label={label}>
  {#if prev !== undefined}
    <button type="button" class="pq-pg prev" disabled={busy} onclick={onprev}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
      <span><small>Previous</small>{prev}</span>
    </button>
  {:else}<span></span>{/if}
  {#if next !== undefined}
    <button type="button" class="pq-pg next" disabled={busy} onclick={onnext}>
      <span><small>Next</small>{next}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
    </button>
  {:else if end}{@render end()}{/if}
</nav>
