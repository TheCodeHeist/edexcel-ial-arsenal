<script lang="ts">
  /* Icon (design-system/ui/icon.md): one of the shared line icons. By default it draws its own 2px round stroke;
     bare leaves the stroke to the CSS around it (the carousel's arrows, the pager), as those places always did. */
  import { ICONS, type IconName } from './icons';
  import type { SVGAttributes } from 'svelte/elements';

  let { name, bare = false, ...rest }: SVGAttributes<SVGSVGElement> & { name: IconName; bare?: boolean } = $props();
</script>

{#if bare}
  <svg viewBox="0 0 24 24" aria-hidden="true" {...rest}><path d={ICONS[name]} />{#if name === 'copy'}<rect x="9" y="9" width="12" height="12" rx="2" />{:else if name === 'search'}<circle cx="11" cy="11" r="8" />{/if}</svg>
{:else}
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" {...rest}>{#if name === 'copy'}<rect x="9" y="9" width="12" height="12" rx="2" />{:else if name === 'search'}<circle cx="11" cy="11" r="8" />{/if}<path d={ICONS[name]} /></svg>
{/if}
