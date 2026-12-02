<script lang="ts">
  /* Minimal phone-only Kernel AI launcher on simulation pages (since kernel.css hides .kx-fab on body.sim <= 600px).
     Each simulation owns its own mobile/tablet layout individually; this component never alters simulation DOM/CSS. */
  import { onMount } from 'svelte';
  import { initSurface, onSurface, getSurface, type Surface } from '../../lib/surface';
  import { kernel } from '../../lib/kernel/store.svelte';

  let surface = $state<Surface>('desktop');
  let carbonDocked = $state(false);

  const visible = $derived(surface === 'phone' && !carbonDocked && !kernel.open);

  onMount(() => {
    initSurface();
    surface = getSurface().surface;
    const sync = () => { carbonDocked = document.documentElement.classList.contains('docked'); };
    sync();
    const offS = onSurface((s) => { surface = s.surface; });
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => { offS(); mo.disconnect(); };
  });
</script>

{#if visible}
  <button type="button" class="sim-ai-fab" onclick={() => (kernel.open = true)} aria-label="Ask Kernel AI">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" />
    </svg>
  </button>
{/if}
