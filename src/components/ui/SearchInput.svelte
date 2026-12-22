<script lang="ts">
  /* The labs' old glass search field, kept so they look the same while they wait to move over. Everything else uses
     SearchField from ui/input-group (design-system/ui/input-group.md); the build fails on a new SearchInput. */
  let { value = $bindable(''), input = $bindable<HTMLInputElement | undefined>(), placeholder, label, size = 'md', oninput, cls = '' }: {
    value: string; input?: HTMLInputElement; placeholder: string; label: string; size?: 'sm' | 'md'; oninput?: (v: string) => void; cls?: string;
  } = $props();
</script>

<label class="search {size} {cls}">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
  <span class="sr-only">{label}</span>
  <input type="search" {placeholder} autocomplete="off" bind:this={input} bind:value oninput={() => oninput?.(value)} />
</label>
