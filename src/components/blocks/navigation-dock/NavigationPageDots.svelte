<script lang="ts">
  let { count, current, labelPrefix = 'Page', onSelect }: {
    count: number;
    current: number;
    labelPrefix?: string;
    onSelect: (index: number) => void;
  } = $props();
</script>

{#each Array.from({length: count}) as _, i}
  <button type="button" class="nav-dot" aria-label={labelPrefix + ' ' + (i + 1)} aria-current={current === i} onclick={() => onSelect(i)}><i></i></button>
{/each}
