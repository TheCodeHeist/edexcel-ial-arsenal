<script lang="ts">
  /* The palette pill in the flat shell's bar: four dots in the live palette's own colours plus its name, e.g.
     "Catppuccin · Latte". It is a shortcut to the Settings popover (PerfPicker), which listens for 'arsenal-settings'. */
  import { onMount } from 'svelte';
  import { initTheme, onTheme, getTheme, type ThemeState } from '../../lib/theme';

  let t = $state<ThemeState | null>(null);

  onMount(() => {
    initTheme();
    t = getTheme();
    return onTheme((s) => (t = s));
  });

  // PerfPicker closes itself on any document click outside it, so this click must not reach the document.
  function open(e: MouseEvent) {
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent('arsenal-settings'));
  }
</script>

<button type="button" class="pal-pill" onclick={open} title="Settings & themes" aria-label={t ? `Theme: ${t.name} ${t.variant}. Open settings` : 'Open settings'}>
  <span class="pal-dots" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
  <span class="pal-name">{t ? `${t.name} · ${t.variant}` : 'Theme'}</span>
</button>
