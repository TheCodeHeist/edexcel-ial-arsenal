<script lang="ts" generics="T extends string">
  /* The simulation top bar: title | tools | mode tabs (design book §2).
     On phone: [←] Title | [Mode ▾] (for 5+ mode labs) | [⋯].
     New Beta attaches Quick Tools to ⋯; Classic retains the native Tools Action Sheet.
     On desktop & tablet, renders the standard header & mode strip untouched. */
  import { tick, onMount } from 'svelte';
  import ThemePicker from './ThemePicker.svelte';
  import PerfPicker from './PerfPicker.svelte';
  import CommandPalette from './CommandPalette.svelte';
  import DataBooklet from './DataBooklet.svelte';
  import { indicator } from '../../lib/motion';
  import './sim-header-overlay.css';
  import SimulationSurface from './drawer/SimulationSurface.svelte';
  import { Button } from './button';
  import { initLayout, getLayout, onLayout, mapHrefToLayout, type LayoutChoice } from '../../lib/layoutChoice';
  import { kernel } from '../../lib/kernel/store.svelte';
  import AskElsewhere from '../kernel/AskElsewhere.svelte';
  import { askPrompt, hideCopyCard } from '../../lib/kernel/handoff';
  import { getSurface, initSurface, onSurface, type Surface } from '../../lib/surface';

  let { title, accent = 1, eyebrow, back, tabs, value, onselect, mobileModeMount, beforeMobileModeOpen, smoothMobileModes = false }: {
    title: string; accent?: number; eyebrow: string; back: { href: string; label: string };
    tabs: readonly (readonly [T, string, string?])[]; value: T; onselect: (v: T) => void;
    mobileModeMount?: HTMLElement; beforeMobileModeOpen?: () => void; smoothMobileModes?: boolean;
  } = $props();

  let tabEl = $state<HTMLElement>();
  let modeSheet = $state(false);
  let modeLeaving = $state(false);
  let modeButton = $state<HTMLButtonElement>();
  let modeY = $state(0);
  let modePanel = $state<HTMLDivElement>();
  let modeReady = $state(false);
  let modeFrame = 0;
  let modeDrag = $state<{ id: number; start: number; last: number; at: number; velocity: number; origin?: number; height?: number } | null>(null);
  let modeCloseTimer: ReturnType<typeof setTimeout>;
  let toolsSheet = $state(false);
  let quickOpen = $state(false);
  let kernelFromQuick = $state(false);
  let moreButton = $state<HTMLButtonElement>();
  let quickPanel = $state<HTMLDivElement>();
  let ly = $state<LayoutChoice>('classic');
  let surface = $state<Surface>('desktop');
  const quickEnabled = $derived(ly === 'next' && surface === 'phone');
  const uid = $props.id();
  const quickId = `${uid}-quick-tools`;
  const modeId = `${uid}-mode-picker`;
  const backHref = $derived(mapHrefToLayout(back.href, ly));

  onMount(() => {
    initLayout();
    initSurface();
    ly = getLayout();
    surface = getSurface().surface;
    const offLayout = onLayout((s) => (ly = s));
    const offSurface = onSurface((s) => (surface = s.surface));
    return () => { offLayout(); offSurface(); clearTimeout(modeCloseTimer); cancelAnimationFrame(modeFrame); };
  });

  function placeQuick() {
    if (!quickPanel || !moreButton) return;
    const a = moreButton.getBoundingClientRect();
    const v = window.visualViewport;
    const x = v?.offsetLeft ?? 0;
    const y = v?.offsetTop ?? 0;
    const w = v?.width ?? document.documentElement.clientWidth;
    const h = v?.height ?? window.innerHeight;
    const top = Math.max(y + 8, a.bottom + 7);
    const right = Math.max(x + 8, Math.min(a.right, x + w - 8));
    let bottom = y + h - 74;
    // Leave launchers physically unobscured, even in landscape or at a larger text scale.
    for (const dock of document.querySelectorAll<HTMLElement>('body.sim :is(.dock,.app-deck-bar)')) {
      const r = dock.getBoundingClientRect();
      if (r.width > 0 && r.top > top && r.bottom <= y + h + 2) bottom = Math.min(bottom, r.top - 8);
    }
    const set = (key: string, value: number) => quickPanel?.style.setProperty(key, `${Math.round(value)}px`);
    set('--quick-top', top);
    set('--quick-right', document.documentElement.clientWidth - right);
    set('--quick-width', Math.max(0, right - x - 8));
    set('--quick-height', Math.max(0, bottom - top));
  }

  function portalSmoothMode(node: HTMLDivElement, enabled: boolean) {
    if (enabled) document.body.append(node);
    return { destroy: () => { if (enabled) node.remove(); } };
  }

  function closeQuick(restore = true, immediate = false) {
    if (!quickOpen) return;
    quickOpen = false;
    if (quickPanel) {
      const copy = quickPanel.querySelector<HTMLElement>('.kx-else:has(.kx-else-card.on)');
      if (copy) hideCopyCard(copy);
      quickPanel.toggleAttribute('data-immediate', immediate);
    }
    if (restore) moreButton?.focus({ preventScroll: true });
  }

  function toggleTools() {
    if (!quickEnabled) { modeSheet = false; toolsSheet = !toolsSheet; return; }
    if (quickOpen) { closeQuick(); return; }
    // The slide-up drawer's backdrop owns the first outside tap. A keyboard or synthetic click cannot skip it.
    if (document.querySelector('.sheet-bg.on,.app-sheet-bg:not(.mode-leaving),.perf-scrim,.modal-bg') || kernel.open) return;
    if (!quickPanel) return;
    modeSheet = false;
    toolsSheet = false;
    quickPanel.removeAttribute('data-immediate');
    placeQuick();
    quickOpen = true;
    // Do not open the phone keyboard. Let the user Tab through a normal group of buttons, without a focus trap.
    void tick().then(() => {
      if (quickOpen) quickPanel?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    });
  }

  $effect(() => {
    if (!quickEnabled || kernel.open) closeQuick(false, true);
  });

  // Kernel is not a focus-trapped modal; only restore the ⋯ opener when this is how it opened.
  $effect(() => {
    if (!kernelFromQuick || kernel.open) return;
    kernelFromQuick = false;
    void tick().then(() => {
      if (!quickEnabled || kernel.open) return;
      const focused = document.activeElement;
      if (focused === document.body || document.querySelector('#kernel-panel')?.contains(focused)) {
        moreButton?.focus({ preventScroll: true });
      }
    });
  });

  $effect(() => {
    if (!quickOpen) return;
    const listeners = new AbortController();
    const { signal } = listeners;
    const inside = (target: EventTarget | null) =>
      target instanceof Node && (quickPanel?.contains(target) || moreButton?.contains(target));
    const fromQuick = (event: Event) => event.composedPath().some(inside);

    // Mobile focus can briefly move into the page between pointerdown and the synthesized click.
    // Do not remove the tapped row during that sequence. Outside taps and keyboard focus still dismiss.
    let pointer: { id: number; until: number } | null = null;
    document.addEventListener('pointerdown', (e) => {
      pointer = fromQuick(e) ? { id: e.pointerId, until: performance.now() + 1000 } : null;
    }, { signal, capture: true });
    document.addEventListener('pointerup', (e) => {
      if (pointer?.id === e.pointerId) pointer.until = performance.now() + 500;
    }, { signal, capture: true });
    document.addEventListener('pointercancel', (e) => {
      if (pointer?.id === e.pointerId) pointer = null;
    }, { signal, capture: true });
    document.addEventListener('click', (e) => {
      if (!quickOpen) return;
      if (fromQuick(e)) {
        const ending = pointer;
        if (ending) setTimeout(() => { if (pointer === ending) pointer = null; }, 0);
        return;
      }
      pointer = null;
      const otherControl = e.target instanceof Element && e.target.closest('button,a[href],input,select,textarea,summary,[tabindex]:not([tabindex="-1"])');
      closeQuick(!otherControl, true);
    }, { signal, capture: true });
    document.addEventListener('focusin', (e) => {
      if (!quickOpen || inside(e.target) || (pointer && performance.now() < pointer.until)) return;
      const clickedCanvas = e.target instanceof Element && e.target.matches('body,body.sim .wrap');
      closeQuick(clickedCanvas, true);
    }, { signal });
    document.addEventListener('keydown', (e) => {
      pointer = null;
      if (!quickOpen || e.key !== 'Escape' || quickPanel?.querySelector('.kx-else-card.on')) return;
      e.preventDefault();
      e.stopPropagation();
      closeQuick();
    }, { signal, capture: true });
    window.addEventListener('scroll', placeQuick, { signal, capture: true, passive: true });
    window.addEventListener('resize', placeQuick, { signal, passive: true });
    window.visualViewport?.addEventListener('resize', placeQuick, { signal, passive: true });
    window.visualViewport?.addEventListener('scroll', placeQuick, { signal, passive: true });
    return () => listeners.abort();
  });

  const manyTabs = $derived(tabs.length >= 5);
  const activeTab = $derived(tabs.find(([v]) => v === value) ?? tabs[0]);
  const activeLabel = $derived(activeTab ? (activeTab[2] ?? activeTab[1]) : '');

  function clearModeMotion() {
    clearTimeout(modeCloseTimer);
    cancelAnimationFrame(modeFrame);
    modeReady = false;
    modeLeaving = false;
    modeDrag = null;
    modeY = 0;
  }

  function closeMode(animate = true) {
    if (!modeSheet) return;
    modeSheet = false;
    modeDrag = null;
    if (quickEnabled && animate && !matchMedia('(prefers-reduced-motion: reduce)').matches && (!smoothMobileModes || document.documentElement.dataset.motion !== 'reduced')) {
      modeLeaving = true;
      modeCloseTimer = setTimeout(clearModeMotion, smoothMobileModes ? 370 : 170);
    } else clearModeMotion();
  }

  // An opted-in workspace can keep this exact launcher in its mobile dock.
  // Move the live node, not a copy; its aria state and focus stay tied to the picker.
  function dockModeLauncher(node: HTMLButtonElement, mount?: HTMLElement) {
    let home: Comment | undefined;
    const update = (next?: HTMLElement) => {
      if (next && node.parentElement !== next) {
        if (!home) { home = document.createComment('mode launcher'); node.before(home); }
        const focussed = document.activeElement === node;
        next.appendChild(node);
        if (focussed) node.focus({ preventScroll: true });
      } else if (!next && home) {
        const focussed = document.activeElement === node;
        home.after(node); home.remove(); home = undefined;
        if (focussed) node.focus({ preventScroll: true });
      }
    };
    update(mount);
    return { update, destroy() { if (home) { node.remove(); home.remove(); } } };
  }

  async function toggleMode() {
    if (modeSheet) { closeMode(); return; }
    if (quickEnabled && beforeMobileModeOpen) {
      beforeMobileModeOpen();
      await tick(); // release the opted-in panel and restore focus before opening this picker
    }
    if (quickEnabled && (document.querySelector('.sheet-bg.on,.perf-scrim,.modal-bg') || kernel.open)) return;
    clearModeMotion();
    closeQuick(false, true);
    toolsSheet = false;
    if (quickEnabled) modeButton?.focus({ preventScroll: true });
    modeSheet = true;
    if (quickEnabled && smoothMobileModes) {
      await tick();
      if (!modeSheet) return;
      // Establish a painted offscreen position once; never replay entry after a drag.
      modeFrame = requestAnimationFrame(() => {
        modeFrame = requestAnimationFrame(() => { if (modeSheet && !modeDrag) modeReady = true; });
      });
    }
  }

  function modeDown(e: PointerEvent) {
    if (!quickEnabled || !modeSheet || modeDrag || !e.isPrimary || e.button !== 0 || !(e.target instanceof Element)
        || !e.target.closest('.app-sheet-grab,.app-sheet-head') || e.target.closest('button')) return;
    let origin = 0;
    if (smoothMobileModes && modePanel) {
      const transform = getComputedStyle(modePanel).transform;
      origin = transform === "none" ? 0 : Math.max(0, new DOMMatrixReadOnly(transform).m42);
      cancelAnimationFrame(modeFrame);
      modeReady = true;
      modeY = origin;
    }
    modeDrag = { id: e.pointerId, start: e.clientY, last: e.clientY, at: e.timeStamp, velocity: 0, origin, height: modePanel?.offsetHeight };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function modeMove(e: PointerEvent) {
    const drag = modeDrag;
    if (!drag || e.pointerId !== drag.id) return;
    const delta = e.clientY - drag.start;
    modeY = smoothMobileModes ? Math.max(0, Math.min(drag.height ?? Infinity, (drag.origin ?? 0) + delta)) : delta > 5 ? delta : 0;
    if (e.timeStamp > drag.at) drag.velocity = (e.clientY - drag.last) / (e.timeStamp - drag.at);
    drag.last = e.clientY;
    drag.at = e.timeStamp;
  }

  function modeEnd(e: PointerEvent) {
    const drag = modeDrag;
    if (!drag || e.pointerId !== drag.id) return;
    const height = (e.currentTarget as HTMLElement).offsetHeight;
    const speed = e.timeStamp - drag.at < 85 ? Math.max(0, Math.min(1.25, drag.velocity)) : 0;
    modeDrag = null;
    const threshold = smoothMobileModes ? Math.max(64, height * .42) : Math.min(98, Math.max(49, height * .3));
    if (e.type === 'pointerup' && modeY > (smoothMobileModes ? 30 : 18) && modeY + speed * (smoothMobileModes ? 65 : 90) > threshold) {
      closeMode();
    } else modeY = 0;
  }

  function pickMode(v: T) {
    const movingLauncher = !!mobileModeMount;
    closeMode();
    onselect(v);
    if (movingLauncher) void tick().then(() => modeButton?.focus({ preventScroll: true }));
  }

  $effect(() => {
    if (surface !== 'phone' && modeSheet) closeMode(false);
  });

  function runTool(which: 'cmd' | 'booklet' | 'ai' | 'settings') {
    toolsSheet = false;
    const fromQuick = quickOpen;
    // Close and restore the launcher before the destination captures its own prior focus.
    closeQuick(true, true);
    if (which === 'ai') {
      kernel.open = true;
      if (fromQuick) {
        kernelFromQuick = true;
        void tick().then(() => document.querySelector<HTMLElement>('#kernel-panel .kx-head button[aria-label="Close Kernel"]')?.focus({ preventScroll: true }));
      }
    } else if (which === 'cmd') {
      window.dispatchEvent(new CustomEvent('arsenal-cmd'));
    } else if (which === 'booklet') {
      window.dispatchEvent(new CustomEvent('arsenal-booklet', fromQuick ? { detail: 'open' } : undefined));
    } else {
      // Defer 1 tick so click-outside listener on PerfPicker doesn't immediately close it
      setTimeout(() => window.dispatchEvent(new CustomEvent('arsenal-settings')), 0);
    }
  }

  $effect(() => {
    void value;
    tick().then(() => {
      const cur = tabEl?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (cur && tabEl && tabEl.scrollWidth > tabEl.clientWidth + 2) {
        cur.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
      }
    });
  });
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') { closeMode(); toolsSheet = false; } }} />

<header class="top" class:many-tabs={manyTabs}>
  <div class="brand">
    <div class="sim-back-row">
      <a class="home-link" href={backHref} aria-label={`Back to ${back.label}`}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
        <span>{back.label}</span>
      </a>
      <p class="eyebrow">{eyebrow}</p>
    </div>
    <h1><span class="d">{title.slice(0, accent)}</span>{title.slice(accent)}</h1>
  </div>

  <div class="top-tools">
    {#if manyTabs}
      <button
        type="button"
        class="app-mode-pill"
        aria-haspopup="dialog"
        aria-expanded={modeSheet}
        aria-controls={quickEnabled && modeSheet ? modeId : undefined}
        bind:this={modeButton}
        use:dockModeLauncher={quickEnabled ? mobileModeMount : undefined}
        onclick={toggleMode}
      >
        <span>{activeLabel}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
    {/if}
    <button
      type="button"
      class="perf-btn app-more-btn"
      aria-label="Tools and settings"
      aria-haspopup="dialog"
      aria-controls={quickEnabled ? quickId : undefined}
      aria-expanded={quickEnabled ? quickOpen : toolsSheet}
      bind:this={moreButton}
      onclick={toggleTools}
    >
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" />
      </svg>
    </button>
    <div class="desktop-tools">
      <CommandPalette />
      <DataBooklet />
      <ThemePicker />
      <PerfPicker />
    </div>
  </div>

  <div class="tabs" bind:this={tabEl} data-count={tabs.length} role="tablist" aria-label="Mode" use:indicator>
    {#each tabs as [v, long, short] (v)}
      <button role="tab" type="button" aria-selected={value === v} aria-label={long} onclick={() => onselect(v)}>
        {#if short}<span class="lg">{long}</span><span class="sm">{short}</span>{:else}{long}{/if}
      </button>
    {/each}
  </div>

  {#if modeSheet || modeLeaving}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="app-sheet-bg" class:beta-mode-bg={quickEnabled} class:smooth-mode-bg={quickEnabled && smoothMobileModes} class:mode-ready={modeReady}
      class:mode-dragging={!!modeDrag} class:mode-leaving={modeLeaving} style:--mode-shade={smoothMobileModes && modeDrag ? String(Math.max(0,1-modeY/Math.max(1,modeDrag.height ?? 1))) : undefined}
      use:portalSmoothMode={quickEnabled && smoothMobileModes} onclick={() => closeMode()}></div>
    <SimulationSurface id={quickEnabled ? modeId : undefined}
      class={['app-sheet',quickEnabled && 'beta-mode-sheet',quickEnabled && smoothMobileModes && 'smooth-mode-sheet',modeReady && 'mode-ready',modeDrag && 'mode-dragging',modeLeaving && 'mode-leaving'].filter(Boolean).join(' ')}
      portal={quickEnabled && smoothMobileModes} bind:ref={modePanel}
      style={quickEnabled ? '--mode-y:'+modeY+'px' : undefined}
      aria-hidden={modeLeaving || undefined} label={`Switch ${title} mode`} modal={true} active={modeSheet} onDismiss={() => closeMode()}
      onpointerdown={modeDown} onpointermove={modeMove} onpointerup={modeEnd}
      onpointercancel={modeEnd} onlostpointercapture={modeEnd}>
      <div class="app-sheet-grab" aria-hidden="true"><i></i></div>
      <div class="app-sheet-head">
        <b>{title} · Modes</b>
        {#if quickEnabled}
          <Button onclick={() => closeMode()}>Done</Button>
        {:else}
          <button type="button" class="modal-x" aria-label="Close" onclick={() => closeMode()}>✕</button>
        {/if}
      </div>
      <div class="app-mode-grid">
        {#each tabs as [v, long] (v)}
          <button type="button" class="app-mode-item" aria-pressed={value === v} onclick={() => pickMode(v)}>
            <span>{long}</span>
            {#if value === v}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 13l4 4L19 7" />
              </svg>
            {/if}
          </button>
        {/each}
      </div>
    </SimulationSurface>
  {/if}

  {#if toolsSheet && !quickEnabled}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="app-sheet-bg" onclick={() => (toolsSheet = false)}></div>
    <SimulationSurface class="app-sheet" label="Tools and settings" modal={true} onDismiss={() => (toolsSheet = false)}>
      <div class="app-sheet-grab" aria-hidden="true"><i></i></div>
      <div class="app-sheet-head">
        <b>Tools &amp; Settings</b>
        <button type="button" class="modal-x" aria-label="Close" onclick={() => (toolsSheet = false)}>✕</button>
      </div>
      {@render toolActions()}
    </SimulationSurface>
  {/if}
</header>


{#if quickEnabled}
  <SimulationSurface bind:ref={quickPanel} portal={true} id={quickId} class="sim-quick-pop" data-open={quickOpen ? '' : undefined}
    label="Tools and settings" active={quickOpen}>
    <h2>Tools &amp; Settings</h2>
    {@render toolActions()}
  </SimulationSurface>
{/if}

{#snippet toolActions()}
  <div class="app-action-list">
    <div class="app-action-pair">
      <button type="button" class="app-action-row" onclick={() => runTool('ai')}>
        <span class="app-action-i accent"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" /></svg></span>
        <span class="app-action-txt"><b>Ask Kernel AI</b><small>Get step-by-step help on this lab</small></span>
      </button>
      <AskElsewhere prompt={() => askPrompt({ ask: 'Help me understand what this lab shows and the Edexcel IAL topic behind it, step by step. I will tell you what I am stuck on.', page: { name: title } })} />
    </div>
    <button type="button" class="app-action-row" onclick={() => runTool('booklet')}>
      <span class="app-action-i"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" /></svg></span>
      <span class="app-action-txt"><b>Formula &amp; Data Booklet</b><small>Constants, equations, periodic &amp; stat tables</small></span>
    </button>
    <button type="button" class="app-action-row" onclick={() => runTool('cmd')}>
      <span class="app-action-i"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg></span>
      <span class="app-action-txt"><b>Quick Search</b><small>Jump to any lab, topic, or past paper</small></span>
    </button>
    <button type="button" class="app-action-row" onclick={() => runTool('settings')}>
      <span class="app-action-i"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" /></svg></span>
      <span class="app-action-txt"><b>Settings &amp; Themes</b><small>Palette, appearance, performance &amp; layout</small></span>
    </button>
  </div>
{/snippet}
