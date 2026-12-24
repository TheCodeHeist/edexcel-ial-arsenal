<script lang="ts">
  /* A compound drawn in the chosen formula style: skeletal or displayed SVG, or structural text. */
  import { chem } from '../../lib/chem';
  import { molSVG } from '../../lib/molecule';
  import { CP } from './data';
  import { useCarbon, type Fmt } from './app.svelte';
  let { id, hl = false, scale, fmt, paint = true }: { id: string; hl?: boolean; scale?: number; fmt?: Fmt; paint?: boolean } = $props();
  const app = useCarbon();
  const f = $derived(fmt ?? app.prefs.fmt);
  const drawing = $derived(f === 'structural' ? '' : molSVG(CP[id].smi, f, { hl, scale }).svg);
  // Keep the exact intrinsic box while a distant card has no internal SVG
  // nodes. This never changes its width, height, aspect ratio or text.
  const visibleDrawing = $derived(paint || !drawing ? drawing : drawing.slice(0, drawing.indexOf('>') + 1) + '</svg>');
</script>

{#if f === 'structural'}<span class="mol-text">{@html chem(CP[id].st)}</span>{:else}{@html visibleDrawing}{/if}
