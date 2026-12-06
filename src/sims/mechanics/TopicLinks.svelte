<script lang="ts">
  /* Shared footer links inside Mechanics Lab side panels: jump directly to Edexcel IAL M1–M3 past-paper
     questions for the active topic tags, or open the Maths Formula Booklet. */
  let { items, extraLink, showBooklet = true }: {
    items: readonly { id: string; label: string }[];
    extraLink?: { href: string; label: string };
    showBooklet?: boolean;
  } = $props();
</script>

<div class="mc-links">
  <div class="mc-links-head">
    <span>Past-paper questions</span>
    {#if showBooklet}
      <button
        type="button"
        class="mc-booklet-btn"
        onclick={() => window.dispatchEvent(new CustomEvent('arsenal-booklet', { detail: 'maths' }))}
      >Maths booklet</button>
    {/if}
  </div>
  <div class="mc-links-chips">
    {#each items as item (item.id)}
      <a class="fchip" href={`/papers/maths/topics/${item.id}/`}>{item.id} · {item.label}</a>
    {/each}
    {#if extraLink}
      <a class="fchip" href={extraLink.href}>{extraLink.label}</a>
    {/if}
  </div>
</div>
