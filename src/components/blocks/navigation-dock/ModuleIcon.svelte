<script lang="ts">
  import { Icon, type IconName } from '../../ui/icon';
  let { path, size=20 }: { path:string; size?:number } = $props();
</script>
{#if path.startsWith('icon:')}
  <Icon name={path.slice(5) as IconName} width={size} height={size}/>
{:else}
  <!-- Same trusted subject icon markup Shell.astro uses. -->
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html path}</svg>
{/if}
