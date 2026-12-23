<script lang="ts">
  /* The labs' phone workspace. Only on data-surface="phone", for the standard lab layouts.
     The stage fills the screen; a tab at the bottom (Controls, Learn, Parts, Inspector, Stock, Notebook, Equations)
     raises that panel from the bottom, and the stage shrinks to stay in view above it, still live. The panels are
     the lab's own: CSS shows the chosen one (data-app-deck), nothing is moved in the DOM.
     It is not a Dialog: the stage must stay usable while a panel is up. But it moves like every other sheet on the
     site: the same notch, the same engine (ui/drawer: snap points at a third, half and 70% of the screen, drag,
     flick, rubber band, a spring on the way up). Here the engine resizes the panel instead of sliding it, through
     --app-sheet-h (registered in app-shell.css so it can be animated). */
  import { onMount, tick } from 'svelte';
  import { outsideDrawerTap } from './drawer/outsideTap';
  import * as Drawer from './drawer';
  import { calmPhoneDrawers } from './dialog/sheet';

  type PaneId = 'controls' | 'learn' | 'parts' | 'inspector' | 'stock' | 'notebook';
  type PaneIcon = 'stage' | 'sliders' | 'book' | 'grid' | 'flask';
  interface Pane { id: PaneId; label: string; icon: PaneIcon }
  const SNAPS = [0.34, 0.5, 0.7] as const;

  let active = $state(false);
  let stageLabel = $state('Stage');
  let stageIcon = $state<PaneIcon>('stage');
  let panes = $state<Pane[]>([]);
  let openPane = $state<PaneId | null>(null);
  let snap = $state(1);
  let cap = $state<HTMLElement>();
  let modalControls = $state<{ layout: HTMLElement; id: string } | null>(null);
  let rail = $state<HTMLElement>();
  let engine: Drawer.SheetMotion | null = null;

  const activePane = $derived(openPane ? panes.find((p) => p.id === openPane) ?? null : null);

  function fireResize() {
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
      setTimeout(() => window.dispatchEvent(new Event('resize')), 220);
    });
  }

  function applyAttrs() {
    const r = document.documentElement;
    if (active && panes.length > 0) {
      r.setAttribute('data-app-workspace', '1');
      r.setAttribute('data-app-deck', openPane ?? 'stage');
      if (!openPane) r.style.setProperty('--app-sheet-h', '0px');
    } else {
      modalControls = null;
      r.removeAttribute('data-app-workspace');
      r.removeAttribute('data-app-deck');
      r.style.removeProperty('--app-sheet-h');
    }
  }

  /* The engine's view of the panel: y is how far below its tallest snap point it is, and the panel's height
     (--app-sheet-h) is what changes. */
  function surface(el: HTMLElement): Drawer.SheetSurface {
    const r = document.documentElement;
    let top = 0;
    const h = (y: number) => `${Math.max(0, Math.round(top - y))}px`;
    return {
      root: el,
      target: r,
      measure(px) {
        const pts = px ?? [0];
        top = Math.max(...pts);
        return { offsets: pts.map((p) => top - p), closed: top };
      },
      place: (y) => r.style.setProperty('--app-sheet-h', h(y)),
      frame: (y) => ({ '--app-sheet-h': h(y) }),
      held(on) { if (on) el.dataset.dragging = ''; else delete el.dataset.dragging; },
      settled: () => fireResize(),
    };
  }

  function stopEngine() {
    engine?.destroy();
    engine = null;
  }

  function closed() {
    stopEngine();
    openPane = null;
    applyAttrs();
    fireResize();
  }

  function showStage() {
    if (openPane === null) return;
    if (engine) void engine.exit().then(closed);
    else closed();
  }

  async function togglePane(p: Pane, trigger: HTMLButtonElement) {
    if (p.id === 'controls' && modalControls) {
      // The opted-in lab owns its native dialog, while this workspace keeps
      // its normal Stage layout and existing closed dock.
      if (!modalControls.layout.hidden) {
        trigger.focus({ preventScroll: true });
        modalControls.layout.dispatchEvent(new Event('arsenal-sim-open-controls'));
      }
      return;
    }
    if (openPane === p.id) { showStage(); return; }
    const wasOpen = openPane !== null;
    openPane = p.id;
    applyAttrs();
    if (wasOpen) { fireResize(); return; }   // switching panels keeps the height it was at
    snap = 1;   // every panel opens half-way, like every other sheet
    await tick();
    if (!cap) return;
    stopEngine();
    engine = new Drawer.SheetMotion(surface(cap), () => ({
      snapPoints: SNAPS, snap, dismissible: true, closeThreshold: 0.3,
      modalMotion: calmPhoneDrawers() ? 'calm' : undefined,
      onSnap: (i) => { snap = i; },
      onDismiss: closed,
    }));
    // typing in a panel (Graph Lab's equations, a search) raises it to its top height while the keyboard is up
    engine.expandWhileTyping((n) => !!n.closest('.layout:not([hidden])>:not(.stage)'));
    engine.enter();
  }

  $effect(() => {
    const selected = openPane, ledge = cap, launcher = rail;
    if (!selected || !ledge || !launcher) return;
    return outsideDrawerTap(el => {
      if (ledge.contains(el) || launcher.contains(el)) return true;
      const panel = el.closest('.layout:not([hidden]) > *');
      if (!panel) return false;
      if (selected === 'learn') return !panel.matches('.stage,.side');
      const classes = { controls: 'side', parts: 'tray', inspector: 'inspector', stock: 'shelf', notebook: 'nb' };
      return panel.classList.contains(classes[selected]);
    }, showStage);
  });

  onMount(() => {
    const r = document.documentElement;
    const wrap = document.querySelector<HTMLElement>('.wrap');
    if (!wrap) return;

    let topRo: ResizeObserver | null = null;
    let observedTop: HTMLElement | null = null;

    function syncTopHeight() {
      const top = wrap?.querySelector<HTMLElement>('.top');
      if (top && top !== observedTop) {
        topRo?.disconnect();
        observedTop = top;
        topRo = new ResizeObserver(() => {
          r.style.setProperty('--app-top-h', `${Math.ceil(top.getBoundingClientRect().height)}px`);
        });
        topRo.observe(top);
      }
      if (top) {
        r.style.setProperty('--app-top-h', `${Math.ceil(top.getBoundingClientRect().height)}px`);
      }
    }

    function scan() {
      syncTopHeight();
      if (r.dataset.surface !== 'phone' || r.classList.contains('docked')) {
        if (active) {
          active = false;
          panes = [];
          openPane = null;
          stopEngine();
          applyAttrs();
        }
        return;
      }

      const layouts = Array.from(wrap!.querySelectorAll<HTMLElement>('.layout'));
      const vis = layouts.find((el) => !el.hidden && !el.classList.contains('practice') && !el.classList.contains('wide'));
      if (!vis || vis.hasAttribute('data-app-workspace-manual')) {
        if (active) {
          active = false;
          panes = [];
          openPane = null;
          stopEngine();
          applyAttrs();
        }
        return;
      }

      const kids = Array.from(vis.children).filter(
        (el): el is HTMLElement => el instanceof HTMLElement && !el.hidden && el.tagName !== 'STYLE' && el.tagName !== 'SCRIPT'
      );
      const hasStage = kids.some((el) => el.classList.contains('stage'));
      if (!hasStage) {
        if (active) {
          active = false;
          panes = [];
          openPane = null;
          stopEngine();
          applyAttrs();
        }
        return;
      }

      const next: Pane[] = [];
      let nextStageLabel = 'Stage';
      let nextStageIcon: PaneIcon = 'stage';

      const hasTray = kids.some((el) => el.classList.contains('tray'));
      const hasInspector = kids.some((el) => el.classList.contains('inspector'));
      const hasShelf = kids.some((el) => el.classList.contains('shelf'));
      const hasNb = kids.some((el) => el.classList.contains('nb'));
      const modalId = vis.dataset.appControlsModal;
      const hasSide = !!modalId || kids.some((el) => el.classList.contains('side'));

      if (hasTray && hasInspector) {
        nextStageLabel = 'Board';
        next.push({ id: 'parts', label: 'Parts', icon: 'grid' });
        next.push({ id: 'inspector', label: 'Inspector', icon: 'sliders' });
      } else if (hasShelf && hasNb) {
        nextStageLabel = 'Bench';
        nextStageIcon = 'flask';
        next.push({ id: 'stock', label: 'Stock', icon: 'grid' });
        next.push({ id: 'notebook', label: 'Notebook', icon: 'book' });
      } else if (hasSide) {
        const isGraph = vis.classList.contains('gl-two');
        nextStageLabel = isGraph ? 'Graph' : 'Stage';
        next.push({ id: 'controls', label: isGraph ? 'Equations' : 'Controls', icon: 'sliders' });
        const hasLearn = kids.some((el) => !el.classList.contains('stage') && !el.classList.contains('side'));
        if (hasLearn) {
          next.push({ id: 'learn', label: 'Learn', icon: 'book' });
        }
      }

      if (next.length === 0) {
        if (active) {
          active = false;
          panes = [];
          openPane = null;
          stopEngine();
          applyAttrs();
        }
        return;
      }

      const layoutTop = Math.max(0, Math.ceil(vis.getBoundingClientRect().top));
      r.style.setProperty('--app-layout-top', `${layoutTop}px`);

      const changed = !active || panes.map((p) => p.id).join(',') !== next.map((p) => p.id).join(',');
      modalControls = modalId ? { layout: vis, id: modalId } : null;
      stageLabel = nextStageLabel;
      stageIcon = nextStageIcon;
      panes = next;
      active = true;
      if (openPane && (modalId || !next.some((p) => p.id === openPane))) {
        openPane = null;
        stopEngine();
      }
      applyAttrs();
      if (changed) fireResize();
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleScan = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(scan, 20);
    };

    const wrapMo = new MutationObserver(scheduleScan);
    wrapMo.observe(wrap, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class', 'data-app-workspace-manual', 'data-app-controls-modal'] });

    const rootMo = new MutationObserver(scheduleScan);
    rootMo.observe(r, { attributes: true, attributeFilter: ['data-surface', 'class'] });

    scan();
    const t1 = setTimeout(scan, 150);
    const t2 = setTimeout(scan, 500);

    return () => {
      if (timer) clearTimeout(timer);
      clearTimeout(t1);
      clearTimeout(t2);
      wrapMo.disconnect();
      rootMo.disconnect();
      topRo?.disconnect();
      r.removeAttribute('data-app-workspace');
      r.removeAttribute('data-app-deck');
      r.style.removeProperty('--app-top-h');
      r.style.removeProperty('--app-layout-top');
      r.style.removeProperty('--app-sheet-h');
      stopEngine();
    };
  });
</script>

{#if active && panes.length > 0}
  {#if activePane}
    <!-- the panel's top edge: drag it by the notch or the title row; tap the notch to step between heights -->
    <div bind:this={cap} class="app-deck-cap">
      <Drawer.Notch engine={() => engine} steps label={`Make ${activePane.label} taller or shorter (arrow keys)`} />
      <div class="app-deck-cap-row" data-drag-handle>
        <b>{activePane.label}</b>
        <button type="button" class="app-deck-close" aria-label={`Close ${activePane.label}`} onclick={showStage}>✕</button>
      </div>
    </div>
  {/if}

  <nav class="app-deck-bar" aria-label="Workspace panels" bind:this={rail}>
    <div class="app-deck-tabs" role={modalControls ? undefined : 'tablist'}>
      <button
        type="button"
        role={modalControls ? undefined : 'tab'}
        class="app-deck-tab"
        aria-current={modalControls ? 'true' : undefined}
        aria-selected={modalControls ? undefined : openPane === null}
        onclick={showStage}
      >
        {#if stageIcon === 'flask'}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M10 2v7.31l-5.2 8.75A2 2 0 0 0 6.52 21h10.96a2 2 0 0 0 1.72-2.94L14 9.31V2" />
            <path d="M8.5 2h7" /><path d="M7 16h10" />
          </svg>
        {:else}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="2.5" />
            <circle cx="9.5" cy="11.5" r="2.5" /><path d="m14.5 9.5 3.5 5H11" />
          </svg>
        {/if}
        <span>{stageLabel}</span>
      </button>
      {#each panes as p (p.id)}
        <button
          type="button"
          role={modalControls ? undefined : 'tab'}
          class="app-deck-tab"
          aria-selected={modalControls ? undefined : openPane === p.id}
          aria-haspopup={modalControls && p.id === 'controls' ? 'dialog' : undefined}
          aria-controls={p.id === 'controls' ? modalControls?.id : undefined}
          onclick={(e) => togglePane(p, e.currentTarget)}
        >
          {#if p.icon === 'sliders'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" />
              <line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" />
              <line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" />
              <line x1="2" y1="14" x2="6" y2="14" /><line x1="10" y1="8" x2="14" y2="8" /><line x1="18" y1="16" x2="22" y2="16" />
            </svg>
          {:else if p.icon === 'book'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
            </svg>
          {:else}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
          {/if}
          <span>{p.label}</span>
        </button>
      {/each}
    </div>
  </nav>
{/if}
