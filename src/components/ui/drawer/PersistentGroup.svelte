<script lang="ts" generics="P extends string">
  import { phonePillRadius } from './phonePillGeometry';
  import { persistentHeadroom } from './persistentHeadroom';
  /* A single nonmodal surface for workspace controls whose launchers and panes stay mounted. */
  import { outsideDrawerTap } from './outsideTap';
  import { onMount, tick, untrack, type Snippet } from 'svelte';
  import Notch from '../dialog/Notch.svelte';
  import { SHEET_SNAPS, SheetMotion, type SheetSurface } from '../dialog/sheet';
  import '../dialog/dialog.css';
  import './phonePillRail.css';
  import { modesDock } from './modesDock';

  type Pane = { id: P; label: string; icon?: Snippet; panelLabel?: string; caption?: Snippet };

  let {
    panes, pane = $bindable(), open = $bindable(false), snap = $bindable(0), content,
    label = 'Workspace panels', readSnap, onSnap, dismissible = true,
    single = false, compactHeight,
  }: {
    panes: readonly Pane[]; pane: P; open?: boolean; snap?: number; content: Snippet<[P]>;
    label?: string; readSnap?: (pane: P) => number;
    onSnap?: (pane: P, index: number) => void; dismissible?: boolean;
    /** Single-pane API compatibility; uses exactly the same surface and rail. */
    single?: boolean; compactHeight?: (pane: P, viewport: number) => number;
  } = $props();

  const id = $props.id();
  const paneId = (value: P) => `${id}-${encodeURIComponent(value)}`;
  let area = $state<HTMLElement>(), shell = $state<HTMLElement>(), rail = $state<HTMLElement>(), panel = $state<HTMLElement>();
  let keyboardInset = $state(0), railHeight = $state(52), peer = $state(false);
  let holding = $state<{ pane: P; snap: number; top: number } | undefined>();
  let motion: SheetMotion | null = null;
  let previous: P | undefined, wasOpen = false, opener: HTMLButtonElement | undefined;
  let version = 0, dragVersion = 0, restoring = 0;
  let skipCloseFocus = false;
  const scrolls = new Map<P, HTMLElement>(), positions = new Map<P, number>();

  function scrollMemory(node: HTMLElement, value: P) {
    scrolls.set(value, node);
    const read = () => { if (open && !holding && pane === value) positions.set(value, node.scrollTop); };
    node.addEventListener('scroll', read, { passive: true });
    return { destroy() { node.removeEventListener('scroll', read); scrolls.delete(value); } };
  }

  function saveScroll(value: P) {
    const node = scrolls.get(value);
    if (node && !node.hidden) positions.set(value, node.scrollTop);
  }

  function restoreScroll(value: P) {
    const ticket = ++restoring;
    void tick().then(() => {
      const node = scrolls.get(value);
      if (ticket === restoring && open && pane === value && node) node.scrollTop = positions.get(value) ?? 0;
    });
  }

  /** One actual phone pull-drawer surface, with a stationary rail and fixed
   * reading width. The physical box and its paint/hit geometry move together,
   * so the lower lip never appears as a separate overlay or discrete clip. */
  function pullSurface(node: HTMLElement, root: HTMLElement, dock: HTMLElement): SheetSurface {
    let high = 52, low = 52, floor = 52, fullWidth = 160, pillWidth = 160, track = 52, topSlack = 0;
    const closed = (y: number) => y >= high - floor - .01;
    const frame = (y: number): Keyframe => {
      const height = Math.max(floor, high - Math.max(-topSlack, y));
      // Below compact, width, lower lip and corners follow the held finger.
      // At either snap, the same full-width reading surface is available.
      const progress = Math.min(1, Math.max(0, (height - floor) / Math.max(1, low - floor)));
      const lip = 4 * progress;
      return {
        height: `${height + lip}px`,
        width: `${pillWidth + (fullWidth - pillWidth) * progress}px`,
        bottom: `${-lip}px`,
        borderRadius: phonePillRadius(progress),
      };
    };
    const readFrame = (): Keyframe => {
      const style = getComputedStyle(node);
      return { height: style.height, width: style.width, bottom: style.bottom, borderRadius: style.borderRadius };
    };
    const place = (y: number) => {
      const f = frame(y);
      node.style.height = String(f.height);
      node.style.width = String(f.width);
      node.style.bottom = String(f.bottom);
      node.style.borderRadius = String(f.borderRadius);
      if (!open || node.hasAttribute('data-dragging') || closed(y)) delete node.dataset.realStop;
      else node.dataset.realStop = y < .01 ? 'expanded' : 'compact';
    };
    return {
      root: node, target: node, presented: () => open, returnsToDock: true, realMorph: true,
      edgeScroll: target => target.closest<HTMLElement>('.group-pane:not([hidden])'),
      topTravel: () => topSlack,
      realTrackHeight: () => track,
      measure(pixels) {
        floor = dock.offsetHeight || 52;
        railHeight = floor;
        fullWidth = root.offsetWidth;
        pillWidth = Math.min(fullWidth, dock.offsetWidth || 160);
        const clearance = getComputedStyle(root);
        const viewport = document.documentElement.clientHeight - keyboardInset;
        const bottom = parseFloat(clearance.paddingBottom) || 0;
        const safeTop = parseFloat(clearance.paddingTop) || 0;
        if (compactHeight) {
          // Existing authored Stock/Notebook and Compounds/Reagents heights
          // remain intact; only the common physical surface moves them.
          track = Math.min(viewport * .97, viewport - safeTop);
          topSlack = Math.min(8, Math.max(0, viewport - track - safeTop));
          high = Math.max(floor + 2, track - bottom);
          low = Math.max(floor + 1, Math.min(high, compactHeight(pane, viewport) - bottom));
        } else {
          const visibleBottom = viewport - bottom;
          const fallbackTop = Math.max(16, safeTop);
          const requestedHeight = pixels ? Math.max(...pixels) : visibleBottom;
          let top = persistentHeadroom(root, fallbackTop, Math.max(fallbackTop, visibleBottom - requestedHeight), fullWidth);
          // On a sideways phone the keyboard leaves too little to type in below the header, so cover the header.
          if (keyboardInset && visibleBottom - top < 240) top = fallbackTop;
          const maximum = Math.max(floor + 2, visibleBottom - top);
          const heights = (pixels ?? [maximum]).map(h => Math.min(maximum, Math.max(floor + 1, Math.round(h))));
          high = Math.max(...heights); low = heights[0];
          track = high + bottom;
          topSlack = Math.min(8, Math.max(0, maximum - high));
        }
        return { offsets: [high - low, 0], closed: high - floor };
      },
      prepare() {
        node.setAttribute('data-moving', '');
      },
      place, frame, readFrame,
      readY() {
        const style = getComputedStyle(node);
        // The lower lip moves with physical height, not the reading rail.
        return high - (parseFloat(style.height) + parseFloat(style.bottom));
      },
      held(on) {
        node.toggleAttribute('data-dragging', on);
        if (on) { dragVersion = version; delete node.dataset.realStop; }
      },
      settled(y) {
        place(y);
        node.removeAttribute('data-moving');
      },
    };
  }

  function clearPresentation(park: boolean) {
    if (park) motion?.park();
    holding = undefined;
    peer = false;
    open = false;
  }

  export function close(restoreFocus = true) {
    if (!open) return;
    if (!holding) saveScroll(pane);
    skipCloseFocus = !restoreFocus;
    const focusInside = !!shell?.contains(document.activeElement);
    version++;
    restoring++;
    motion?.forgetTypingRestore();
    clearPresentation(!!holding);
    if (restoreFocus && focusInside) {
      const button = opener?.isConnected ? opener : [...(rail?.querySelectorAll('button') ?? [])]
        .find(candidate => candidate.getAttribute('aria-controls') === paneId(pane));
      button?.focus({ preventScroll: true });
    }
  }

  /** Give the board its hit area back without detaching or deactivating the captured source. */
  export function suspendForItemDrag(): boolean {
    if (!open || holding) return false;
    version++;
    saveScroll(pane);
    holding = { pane, snap, top: positions.get(pane) ?? 0 };
    return true;
  }

  export function finishItemDrag(placed: boolean) {
    const transfer = holding;
    if (!transfer) return;
    if (placed) { close(false); return; }
    pane = transfer.pane;
    snap = transfer.snap;
    holding = undefined;
    const node = scrolls.get(transfer.pane);
    if (node) node.scrollTop = transfer.top;
  }

  /** Keep the field being typed in on screen once the panel is shorter. */
  function revealFocused() {
    const node = scrolls.get(pane), field = document.activeElement;
    if (!open || !node || !field || !node.contains(field)) return;
    const view = node.getBoundingClientRect(), at = field.getBoundingClientRect(), gap = 12;
    if (at.bottom > view.bottom - gap) node.scrollTop += Math.min(at.bottom - view.bottom + gap, at.top - view.top);
    else if (at.top < view.top) node.scrollTop += at.top - view.top - gap;
  }

  // The keyboard takes its space from the panel's height. Lifting the panel alone would push its top,
  // with the notch and often the field itself, off the screen.
  $effect(() => {
    const inset = keyboardInset;
    untrack(() => {
      if (!open || holding || !motion) return;
      void motion.refit().then(() => { if (inset && inset === keyboardInset) revealFocused(); });
    });
  });

  function savedStop(value: P, fallback: number) {
    const desired = readSnap?.(value) ?? fallback;
    return Math.min(Math.max(0, Number.isInteger(desired) ? desired : 0), SHEET_SNAPS.length - 1);
  }

  $effect(() => {
    if ($modesDock === 'hidden') untrack(() => close(false));
  });

  $effect(() => {
    if (!area || !shell || !rail || !panel) return;
    const box = shell;
    const instance = new SheetMotion(pullSurface(box, area, rail), () => ({
      snapPoints: SHEET_SNAPS, snap, dismissible, closeThreshold: .3,
      onSnap(index, reason) {
        snap = index;
        if (reason === 'user' && open && !holding) onSnap?.(pane, index);
      },
      onDismiss() { if (dragVersion === version && !holding) close(); },
    }));
    motion = instance;
    instance.expandWhileTyping(element => open && !holding && box.contains(element));
    untrack(() => instance.park());
    return () => { instance.destroy(); if (motion === instance) motion = null; };
  });

  $effect(() => {
    const next = pane, shown = open;
    if (!shell || !area || !rail || !panel) return;
    untrack(() => {
      const before = previous;
      previous = next;
      if (!shown) {
        if (wasOpen) {
          motion?.forgetTypingRestore();
          if (!skipCloseFocus && $modesDock !== 'hidden' && shell?.contains(document.activeElement)) {
            const button = opener?.isConnected ? opener : [...(rail?.querySelectorAll('button') ?? [])]
              .find(candidate => candidate.getAttribute('aria-controls') === paneId(pane));
            button?.focus({ preventScroll: true });
          }
          motion?.measure();
          void motion?.exit();
        }
        wasOpen = false;
        skipCloseFocus = false;
        return;
      }
      if (!wasOpen) {
        wasOpen = true;
        snap = savedStop(next, snap);
        motion?.enter();
        restoreScroll(next);
      } else if (before !== undefined && next !== before) {
        motion?.forgetTypingRestore();
        const nextSnap = savedStop(next, snap);
        // A real-layout consumer may have a different compact stop per pane.
        // Read the current painted geometry before moving to the new stop.
        const changeHeight = snap !== nextSnap || !!compactHeight;
        peer = true;
        if (compactHeight) motion?.measure();
        snap = nextSnap;
        if (changeHeight) {
            motion?.goTo(nextSnap);
        }
        restoreScroll(next);
      }
    });
  });

  onMount(() => {
    const viewport = window.visualViewport;
    let queued = false, disposed = false;
    function fit() {
      if (queued || disposed) return;
      queued = true;
      // A focused input can be removed during a Svelte update. Read settled
      // focus after that update rather than writing state inside focusout.
      queueMicrotask(() => {
        queued = false;
        if (disposed) return;
        keyboardInset = viewport && open && !holding && shell?.contains(document.activeElement)
          ? Math.max(0, document.documentElement.clientHeight - viewport.height - viewport.offsetTop) : 0;
      });
    }
    // Width changes while closed (for example, translated labels) must still match the measured rail.
    const sizes = new ResizeObserver(() => { if (!open && !wasOpen && !holding) motion?.park(); });
    if (area) sizes.observe(area);
    if (rail) sizes.observe(rail);
    viewport?.addEventListener('resize', fit);
    viewport?.addEventListener('scroll', fit);
    document.addEventListener('focusin', fit);
    document.addEventListener('focusout', fit);
    return () => {
      disposed = true;
      sizes.disconnect();
      viewport?.removeEventListener('resize', fit);
      viewport?.removeEventListener('scroll', fit);
      document.removeEventListener('focusin', fit);
      document.removeEventListener('focusout', fit);
    };
  });

  function activate(value: P, event: MouseEvent) {
    if (holding) return;
    if (open && pane === value) { close(); return; }
    if (open) saveScroll(pane);
    version++;
    const ticket = version;
    opener = event.currentTarget as HTMLButtonElement;
    pane = value;
    open = true;
    if (event.detail === 0) void tick().then(() => {
      if (ticket === version && open && !holding) {
        const target = shell?.querySelector<HTMLButtonElement>('button.ui-notch') ?? shell;
        target?.focus({ preventScroll: true });
      }
    });
  }

  $effect(() => {
    const owner = area;
    if (!open || holding || !dismissible || !owner) return;
    return outsideDrawerTap(el => owner.contains(el), () => close(false));
  });

  function escape(event: KeyboardEvent) {
    if (!open || holding || !dismissible || event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return;
    const target = event.target;
    if (!(target instanceof Node) || !area?.contains(target)) return;
    event.preventDefault();
    close();
  }
</script>

<svelte:window onkeydown={escape} />

<div class="ui-persistent-group" class:ui-persistent-area={single} class:holding={!!holding} bind:this={area}
  data-modes-dock={$modesDock} inert={$modesDock === 'hidden'}
  style:--group-keyboard="{keyboardInset}px" style:--persistent-keyboard="{keyboardInset}px" style:--group-rail-height="{railHeight}px">
  <div class="group-shell" class:ui-persistent={single} class:open={open && single}
    id={single ? paneId(pane) : undefined} aria-label={panes.find(item => item.id === pane)?.panelLabel ?? panes.find(item => item.id === pane)?.label ?? label}
    role="region" tabindex="-1" inert={!open} aria-hidden={!open} bind:this={shell}>
    <div class="group-panel" class:ui-persistent-panel={single} bind:this={panel}>
      <Notch engine={() => motion} steps />
      {#each panes as item (item.id)}
        <div id={single ? undefined : paneId(item.id)} class="group-pane" class:ui-persistent-body={single} class:peer={peer && pane === item.id}
          hidden={pane !== item.id} use:scrollMemory={item.id}>
          {@render content(item.id)}
        </div>
      {/each}
    </div>
  </div>
  <div class="group-rail phone-pill-rail" class:ui-persistent-rail={single} role="group" aria-label={label} bind:this={rail}>
    {#each panes as item (item.id)}
      <button type="button" class:ui-persistent-launcher={single} aria-controls={paneId(item.id)} aria-expanded={open && !holding && pane === item.id}
        onclick={(event) => activate(item.id, event)}>
        {@render item.icon?.()}<span>{#if item.caption}{@render item.caption()}{:else}{item.label}{/if}</span>
      </button>
    {/each}
  </div>
</div>

<style>
  .ui-persistent-group {
    --group-gap:8px;
    --group-safe:max(var(--group-gap),env(safe-area-inset-left,0px),env(safe-area-inset-right,0px));
    --group-width:calc(100dvw - 2 * var(--group-safe));
    --group-body-bottom:28px;
    position:fixed; z-index:var(--z-sheet); left:50dvw;
    top:calc(100dvh - var(--group-keyboard,0px)); translate:-50% -100%;
    width:var(--group-width);
    padding-top:max(0px,calc(env(safe-area-inset-top,0px) + 4px));
    padding-bottom:calc(var(--group-gap) + env(safe-area-inset-bottom,0px));
    pointer-events:none;
  }
  .group-shell,.group-rail {
    bottom:calc(var(--group-gap) + env(safe-area-inset-bottom,0px));
    position:absolute; left:50%; translate:-50%; box-sizing:border-box;
    background:var(--panel);
  }
  .group-shell {
    bottom:0; margin-bottom:calc(var(--group-gap) + env(safe-area-inset-bottom,0px));
    width:min(160px,100%); height:var(--group-rail-height); border-radius:26px;
    overflow:hidden; overflow:clip;
  }
  .group-shell:not([inert]) { pointer-events:auto; box-shadow:none; }
  .group-shell::after {
    content:""; position:absolute; inset:0; border:1px solid var(--rim); border-radius:inherit;
    pointer-events:none; opacity:0;
  }
  .group-panel {
    position:absolute; top:0; bottom:calc(var(--group-rail-height) + 12px); left:50%; translate:-50%;
    width:100%; display:flex; flex-direction:column; min-height:0;
  }
  .group-panel :global(.ui-grab) { display:flex; justify-content:center; flex:none; touch-action:none; }
  .group-pane {
    flex:1; min-height:0; overflow:auto; overscroll-behavior:contain; scrollbar-width:none;
    align-self:center; width:calc(var(--group-width) - 2px); box-sizing:border-box;
    padding:10px 0 var(--group-body-bottom); overflow-anchor:none; -webkit-overflow-scrolling:touch;
  }
  .group-pane[hidden] { display:none; }
  .group-pane::-webkit-scrollbar { display:none; }
  .group-rail { max-width:100%; }
  .group-panel :global(.ui-grab[data-drag-handle] > .ui-notch) { padding:0; }
  .group-panel :global(.ui-notch i) {
    width:42px; height:5px; border-radius:3px;
    background:color-mix(in srgb,var(--ink) 24%,transparent); transition:none;
  }
  /* Exactly the reference cadence: rim appears after the physical grow. */
  .group-shell:not([inert]):global([data-real-stop="compact"]:not([data-dragging]))::after {
    animation:pull-compact-outline .13s ease-out .36s both;
  }
  .group-shell:not([inert]):global([data-real-stop="expanded"]:not([data-dragging]))::after {
    animation:pull-expanded-outline .13s ease-out .36s both;
  }
  @keyframes pull-compact-outline { from { opacity:0 } to { opacity:1 } }
  @keyframes pull-expanded-outline { from { opacity:0 } to { opacity:1 } }
  @media(prefers-reduced-motion:reduce) {
    .group-shell:not([inert]):global([data-real-stop])::after { animation:none; opacity:1; }
  }
  :global(:root[data-motion="reduced"]) .group-shell:not([inert]):global([data-real-stop])::after {
    animation:none; opacity:1;
  }
  @media(orientation:landscape) and (max-height:500px) {
    .ui-persistent-group { --group-body-bottom:max(4px,calc(20px - env(safe-area-inset-bottom,0px))); }
  }
  .holding :is(.group-shell,.group-rail) { opacity:0; }
  .holding :global(*) { pointer-events:none !important; }

  @media (prefers-reduced-motion:no-preference){
    :global(:root:not([data-motion="reduced"])) .group-pane.peer { animation:group-peer-in .45s var(--ease-out); }
    @keyframes group-peer-in { from{ opacity:.25; translate:0 5px; } }
  }
  @media (prefers-reduced-motion:reduce){ .group-shell::after{transition:none;} }
</style>
