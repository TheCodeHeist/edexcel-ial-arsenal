<script lang="ts">
  /* Native 100dvh Phone Split-Deck Workspace controller.
     Active ONLY on data-surface="phone" (never desktop or tablet) for standard simulation layouts.
     Zero DOM reparenting — drives layout purely via data-app-workspace / data-app-deck / data-app-snap
     attributes on <html> so Svelte 5 reactivity and WebGL/canvas lifecycles stay 100% intact. */
  import { onMount } from 'svelte';

  type PaneId = 'controls' | 'learn' | 'parts' | 'inspector' | 'reagents' | 'stock' | 'notebook';
  type PaneIcon = 'sliders' | 'book' | 'grid' | 'flask';
  interface Pane { id: PaneId; label: string; icon: PaneIcon }

  let active = $state(false);
  let panes = $state<Pane[]>([]);
  let current = $state<PaneId>('controls');
  let snap = $state<'split' | 'stage' | 'deck'>('split');

  function fireResize() {
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
      setTimeout(() => window.dispatchEvent(new Event('resize')), 180);
    });
  }

  function applyAttrs() {
    const r = document.documentElement;
    if (active && panes.length > 0) {
      r.setAttribute('data-app-workspace', '1');
      r.setAttribute('data-app-deck', current);
      r.setAttribute('data-app-snap', snap);
    } else {
      r.removeAttribute('data-app-workspace');
      r.removeAttribute('data-app-deck');
      r.removeAttribute('data-app-snap');
    }
  }

  function pickPane(id: PaneId) {
    current = id;
    if (id === 'learn' || id === 'notebook') {
      snap = 'deck';
    } else if (snap === 'stage' || snap === 'deck') {
      snap = 'split';
    }
    applyAttrs();
    fireResize();
  }

  function toggleStageFocus() {
    snap = snap === 'stage' ? 'split' : 'stage';
    applyAttrs();
    fireResize();
  }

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
          applyAttrs();
        }
        return;
      }

      const layouts = Array.from(wrap!.querySelectorAll<HTMLElement>('.layout'));
      const vis = layouts.find((el) => !el.hidden && !el.classList.contains('practice') && !el.classList.contains('wide'));
      if (!vis) {
        if (active) {
          active = false;
          panes = [];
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
          applyAttrs();
        }
        return;
      }

      const next: Pane[] = [];
      const hasTray = kids.some((el) => el.classList.contains('tray'));
      const hasInspector = kids.some((el) => el.classList.contains('inspector'));
      const hasShelf = kids.some((el) => el.classList.contains('shelf'));
      const hasNb = kids.some((el) => el.classList.contains('nb'));
      const hasSide = kids.some((el) => el.classList.contains('side'));

      if (hasTray && hasInspector) {
        next.push({ id: 'parts', label: 'Parts', icon: 'grid' });
        next.push({ id: 'inspector', label: 'Inspector', icon: 'sliders' });
      } else if (hasShelf && hasNb) {
        next.push({ id: 'reagents', label: 'Reagents', icon: 'flask' });
        next.push({ id: 'stock', label: 'Stock', icon: 'grid' });
        next.push({ id: 'notebook', label: 'Notebook', icon: 'book' });
      } else if (hasSide) {
        const isGraph = vis.classList.contains('gl-two');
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
          applyAttrs();
        }
        return;
      }

      const changed = !active || panes.map((p) => p.id).join(',') !== next.map((p) => p.id).join(',');
      panes = next;
      active = true;
      if (!next.some((p) => p.id === current)) {
        current = next[0].id;
        snap = 'split';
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
    wrapMo.observe(wrap, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });

    const rootMo = new MutationObserver(scheduleScan);
    rootMo.observe(r, { attributes: true, attributeFilter: ['data-surface', 'class'] });

    scan();
    // Re-scan once hydration settles for client:load sims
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
      r.removeAttribute('data-app-snap');
      r.style.removeProperty('--app-top-h');
    };
  });
</script>

{#if active && panes.length > 0}
  <nav class="app-deck-bar" aria-label="Workspace panels">
    <div class="app-deck-tabs" role="tablist">
      {#each panes as p (p.id)}
        <button
          type="button"
          role="tab"
          class="app-deck-tab"
          aria-selected={current === p.id && snap !== 'stage'}
          onclick={() => pickPane(p.id)}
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
          {:else if p.icon === 'grid'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
          {:else}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M10 2v7.31l-5.2 8.75A2 2 0 0 0 6.52 21h10.96a2 2 0 0 0 1.72-2.94L14 9.31V2" />
              <path d="M8.5 2h7" /><path d="M7 16h10" />
            </svg>
          {/if}
          <span>{p.label}</span>
        </button>
      {/each}
    </div>
    <button
      type="button"
      class="app-stage-toggle"
      aria-pressed={snap === 'stage'}
      aria-label={snap === 'stage' ? 'Restore split view' : 'Expand simulation stage'}
      title={snap === 'stage' ? 'Restore split view' : 'Expand simulation stage'}
      onclick={toggleStageFocus}
    >
      {#if snap === 'stage'}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" />
        </svg>
      {:else}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
        </svg>
      {/if}
    </button>
  </nav>
{/if}
