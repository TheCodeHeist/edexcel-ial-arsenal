<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import BottomDrawer from './drawer/SimulationDock.svelte';
  import { drawerSnapMemory } from '../../lib/drawerSnapMemory';

  let { scope, controls, active, label = 'Controls', startExpanded = false }: {
    scope: string; controls: Snippet; active: boolean; label?: string; startExpanded?: boolean;
  } = $props();

  type Pane = 'controls';
  const sliders = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16M8 5v4m8 1v4m-6 1v4"/></svg>';
  const panes = $derived<readonly (readonly [Pane, string, string])[]>([['controls', label, sliders]]);
  const namespace = untrack(() => scope);
  const heights = drawerSnapMemory<Pane>(namespace, () => startExpanded ? 'expanded' : 'compact');
  let open = $state(false);
  let host = $state<HTMLElement>(), drawer = $state<ReturnType<typeof BottomDrawer>>();
  let height = $state(720), bottom = $state(720);
  let pressInside = false;
  const compact = $derived(Math.round(Math.min(height * .67, Math.max(height < 480 ? 196 : 280, height * .55), 500)));

  function measure() {
    const viewport = window.visualViewport;
    const h = viewport?.height ?? window.innerHeight;
    if (!h) return;
    height = h;
    bottom = (viewport?.offsetTop ?? 0) + h;
  }
  export function dismiss() { if (open) drawer?.close(true); }
  function accepts(target: EventTarget | null) {
    if (!(target instanceof Element) || !host) return false;
    if (host.contains(target)) return true;
    const previous = host.previousElementSibling;
    const stage = previous?.matches('.stage') ? previous : previous?.querySelector(':scope > .stage');
    return !!stage?.contains(target) && !!target.closest('button,a,input,select,textarea,canvas,svg,[role="button"],[role="slider"],[data-stage-interactive]');
  }
  function press(event: PointerEvent) {
    if (event.isPrimary) pressInside = accepts(event.target);
  }
  function outside(event: MouseEvent) {
    const continuedInside = event.isTrusted && event.detail > 0 && pressInside;
    pressInside = false;
    if (!open || !host || accepts(event.target)) return;
    if (event.target instanceof Element && event.target.closest('.top .app-mode-pill,.top .tabs button')) return;
    if (document.querySelector('.modal-bg:not([hidden]), .perf-scrim, .cmd-modal')) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (!continuedInside) drawer?.close(false, event.isTrusted && event.detail > 0);
  }
  $effect(() => {
    if (!active) { open = false; return; }
    measure();
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('scroll', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('scroll', measure);
    };
  });
  $effect(() => {
    if (!active || !open) return;
    window.addEventListener('arsenal-sim-dismiss-drawer', dismiss);
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('click', outside, true);
    return () => {
      pressInside = false;
      window.removeEventListener('arsenal-sim-dismiss-drawer', dismiss);
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('click', outside, true);
    };
  });
</script>

{#if active}
  <div class="sim-standard-drawer" bind:this={host} style:--standard-vh="{height}px" style:--dock-viewport-bottom="{bottom}px">
    <BottomDrawer bind:this={drawer} bind:open pane="controls" {panes} snapPoints
      external={{ id: `sim-controls-${scope.replace(/[^a-z0-9_-]/gi, '-')}`, title: label, compactHeight: compact, showDock: true,
        persistentDock: true, nonModal: true, beforeOpen: measure, ...heights }}>
      {#snippet content()}
        <div class="sim-standard-controls">{@render controls()}</div>
      {/snippet}
    </BottomDrawer>
  </div>
{/if}

<style>
  :global(.sim-standard-drawer .persistent-drawer-scope > .drawer-persistent-dock){
    height:var(--dock-pill-height,52px);
    top:calc(var(--dock-viewport-bottom,100dvh) - var(--sim-dock-gap,12px) - env(safe-area-inset-bottom,0px) - var(--dock-pill-height,52px));
    background:none;border:0;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;
  }
  :global(.sim-standard-drawer .persistent-drawer-scope > .sheet-bg){pointer-events:none}
  :global(.sim-standard-drawer .drawer-persistent-sheet.snap-sheet){
    --sheet-height:min(97dvh,calc(var(--standard-vh,100dvh) - max(10px,calc(env(safe-area-inset-top,0px) + 4px))));
  }
  :global(html:has(.beta-mode-sheet:not(.mode-leaving)) .sim-standard-drawer .drawer-persistent-dock){visibility:hidden}
  :global(html:has(.beta-mode-sheet.mode-leaving) .sim-standard-drawer .drawer-persistent-dock){
    animation:standard-dock-rise .36s cubic-bezier(.2,.8,.23,1) both;pointer-events:none;
  }
  :global(html:has(.beta-mode-sheet.mode-leaving) .sim-standard-drawer .drawer-dock-tabs button){pointer-events:none}
  @keyframes -global-standard-dock-rise {
    from{translate:0 calc(var(--dock-pill-height,52px) + var(--sim-dock-gap,12px) + env(safe-area-inset-bottom,0px));opacity:0}
    to{translate:0 0;opacity:1}
  }
  @media(prefers-reduced-motion:reduce){
    :global(html:has(.beta-mode-sheet.mode-leaving) .sim-standard-drawer .drawer-persistent-dock){animation:none}
  }
  :global(:root[data-motion="reduced"]:has(.beta-mode-sheet.mode-leaving) .sim-standard-drawer .drawer-persistent-dock){animation:none}
  :global(.sim-standard-drawer .drawer-persistent-sheet .sheet-body){contain:layout paint;overflow-anchor:none;padding:8px 12px 16px;}
  .sim-standard-controls{min-width:0;display:grid;gap:8px}
  :global(.sim-standard-controls .side){min-width:0;display:grid;gap:8px}
  :global(.sim-standard-controls .panel){min-width:0}
</style>
