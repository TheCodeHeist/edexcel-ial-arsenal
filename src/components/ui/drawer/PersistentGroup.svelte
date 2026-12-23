<script lang="ts" generics="P extends string">
  import { persistentHeadroom } from './persistentHeadroom';
  /* A single nonmodal surface for workspace controls whose launchers and panes stay mounted. */
  import { outsideDrawerTap } from './outsideTap';
  import { onMount, tick, untrack, type Snippet } from 'svelte';
  import Notch from '../dialog/Notch.svelte';
  import { SHEET_SNAPS, SheetMotion, type SheetSurface } from '../dialog/sheet';
  import '../dialog/dialog.css';
  import { modesDock } from './modesDock';

  type Pane = { id: P; label: string; icon?: Snippet };

  let {
    panes, pane = $bindable(), open = $bindable(false), snap = $bindable(0), content,
    label = 'Workspace panels', readSnap, onSnap, dismissible = true,
    realMorph = false, compactHeight,
  }: {
    panes: readonly Pane[]; pane: P; open?: boolean; snap?: number; content: Snippet<[P]>;
    label?: string; readSnap?: (pane: P) => number;
    onSnap?: (pane: P, index: number) => void; dismissible?: boolean;
    realMorph?: boolean; compactHeight?: (pane: P, viewport: number) => number;
  } = $props();

  const id = $props.id();
  const paneId = (value: P) => `${id}-${encodeURIComponent(value)}`;
  let area = $state<HTMLElement>(), shell = $state<HTMLElement>(), rail = $state<HTMLElement>(), panel = $state<HTMLElement>();
  let keyboardInset = $state(0), railHeight = $state(52), rim = $state(false), peer = $state(false);
  let holding = $state<{ pane: P; snap: number; top: number } | undefined>();
  let motion: SheetMotion | null = null;
  let previous: P | undefined, wasOpen = false, opener: HTMLButtonElement | undefined;
  let version = 0, dragVersion = 0, restoring = 0, closedAt = 0;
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

  /** The original mobile morph. Layout geometry and the clickable box move
   * together, not as independently composited clip and child transform tracks.
   * The shared SheetMotion engine still owns gestures, interruption, focus and
   * reduced motion. Only this explicitly selected surface changes geometry. */
  function realSurface(node: HTMLElement, root: HTMLElement, dock: HTMLElement): SheetSurface {
    let high = 52, floor = 52, fullWidth = 160, pillWidth = 160, track = 52;
    const closed = (y: number) => y >= high - floor - .01;
    const frame = (y: number): Keyframe => {
      const shut = closed(y) && !node.hasAttribute('data-dragging');
      const lip = shut ? 0 : 4;
      return {
        height: `${Math.max(floor, high - y) + lip}px`,
        width: `${shut ? pillWidth : fullWidth}px`,
        bottom: `${-lip}px`,
        borderRadius: shut ? `${floor / 2}px` : '24px',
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
      realTrackHeight: () => track,
      measure() {
        floor = dock.offsetHeight || 52;
        railHeight = floor;
        fullWidth = root.offsetWidth;
        pillWidth = Math.min(fullWidth, dock.offsetWidth || 160);
        const clearance = getComputedStyle(root);
        const viewport = document.documentElement.clientHeight - keyboardInset;
        const bottom = parseFloat(clearance.paddingBottom) || 0;
        const safeTop = parseFloat(clearance.paddingTop) || 0;
        // The expanded stop is the original 97% viewport stop, bounded by
        // physical safe-area insets rather than an arbitrary desktop width cap.
        track = Math.min(viewport * .97, viewport - safeTop);
        high = Math.max(floor + 2, track - bottom);
        const wish = compactHeight?.(pane, viewport) ?? viewport * .5;
        const low = Math.max(floor + 1, Math.min(high, wish - bottom));
        closedAt = high - floor;
        return { offsets: [high - low, 0], closed: closedAt };
      },
      prepare() {
        rim = false;
        node.setAttribute('data-moving', '');
      },
      place, frame, readFrame,
      readY() {
        const style = getComputedStyle(node);
        // The 4px lower lip is painted separately from the vertical travel.
        return high - (parseFloat(style.height) + parseFloat(style.bottom));
      },
      held(on) {
        node.toggleAttribute('data-dragging', on);
        if (on) { dragVersion = version; rim = false; delete node.dataset.realStop; }
      },
      settled(y) {
        place(y);
        node.removeAttribute('data-moving');
        if (!holding) rim = open && y < closedAt - 1;
      },
    };
  }

  function surface(node: HTMLElement, body: HTMLElement, root: HTMLElement, dock: HTMLElement): SheetSurface {
    let high = 52, low = 52, startWidth = 160, endWidth = 160, floor = 52;
    const heightAt = (y: number) => Math.max(floor, high - Math.max(0, y));
    const progressAt = (y: number) => Math.min(1, (heightAt(y) - floor) / Math.max(1, low - floor));
    const widthAt = (y: number) => startWidth + (endWidth - startWidth) * progressAt(y);
    const lipAt = (y: number) => 4 * progressAt(y);
    function radiusAt(y: number) {
      const t = progressAt(y);
      // Start at the rail's measured half-height and settle at the shared sheet radius.
      return `calc(${floor / 2 * (1 - t)}px + ${t} * var(--r-xl))`;
    }
    const cutAt = (y: number) => high - heightAt(y);
    const clip = (y: number) => `inset(${cutAt(y)}px ${(endWidth - widthAt(y)) / 2}px ${4 - lipAt(y)}px round ${radiusAt(y)})`;
    const translated = (y: number) => `translateY(${cutAt(y)}px)`;

    function size(height: number, width: number, lip: number, radius: string) {
      node.style.height = `${height}px`;
      node.style.width = `${width}px`;
      node.style.bottom = `${-lip}px`;
      node.style.borderRadius = radius;
    }

    return {
      root: node, target: node, presented: () => open, returnsToDock: true,
      measure(pixels) {
        floor = dock.offsetHeight || 52;
        railHeight = floor;
        endWidth = root.offsetWidth;
        startWidth = Math.min(endWidth, dock.offsetWidth || 160);
        const clearance = getComputedStyle(root);
        const visibleBottom = document.documentElement.clientHeight - keyboardInset - parseFloat(clearance.paddingBottom);
        const fallbackTop = parseFloat(clearance.paddingTop);
        const requestedHeight = pixels ? Math.max(...pixels) : visibleBottom;
        const top = persistentHeadroom(root, fallbackTop, Math.max(fallbackTop, visibleBottom - requestedHeight), endWidth);
        const maximum = Math.max(floor + 2, visibleBottom - top);
        const heights = (pixels ?? [maximum]).map(h => Math.min(maximum, Math.max(floor + 1, Math.round(h))));
        high = Math.max(...heights);
        low = heights[0];
        closedAt = high - floor;
        return { offsets: heights.map(h => high - h), closed: closedAt };
      },
      prepare() {
        if (node.hasAttribute('data-moving')) return;
        // The runner lays out a single full-size plane at the start. Only a
        // clip and an unscaled translation change until the next settled stop.
        rim = false;
        size(high + 4, endWidth, 4, '0');
        node.setAttribute('data-moving', '');
      },
      place(y) {
        if (!node.hasAttribute('data-moving')) return;
        node.style.clipPath = clip(y);
        body.style.transform = translated(y);
      },
      frame: y => ({ clipPath: clip(y) }),
      readFrame: () => ({ clipPath: getComputedStyle(node).clipPath }),
      animateCompanion: (from, to, options) =>
        body.animate([{ transform: translated(from) }, { transform: translated(to) }], options),
      readY() {
        const transform = getComputedStyle(body).transform;
        return transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42;
      },
      held(on) {
        node.toggleAttribute('data-dragging', on);
        if (on) { dragVersion = version; rim = false; }
      },
      settled(y) {
        // Use the real height at each stop, not a near-full scrollport hidden
        // under a compact mask. This keeps the last item and its focus target reachable.
        size(heightAt(y) + lipAt(y), widthAt(y), lipAt(y), radiusAt(y));
        node.removeAttribute('data-moving');
        node.style.removeProperty('clip-path');
        body.style.removeProperty('transform');
        if (!holding) rim = open && y < closedAt - 1;
      },
    };
  }

  function clearPresentation(park: boolean) {
    if (park) motion?.park();
    holding = undefined;
    rim = false;
    peer = false;
    open = false;
  }

  export function close(restoreFocus = true) {
    if (!open) return;
    if (!holding) saveScroll(pane);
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
    const instance = new SheetMotion(realMorph ? realSurface(box, area, rail) : surface(box, panel, area, rail), () => ({
      snapPoints: SHEET_SNAPS, snap, dismissible, closeThreshold: .3,
      onSnap(index, reason) {
        snap = index;
        rim = false;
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
          motion?.measure();
          void motion?.exit();
        }
        wasOpen = false;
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
        const changeHeight = snap !== nextSnap || realMorph;
        peer = true;
        if (realMorph) motion?.measure();
        snap = nextSnap;
        if (changeHeight) {
          rim = false;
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

<div class="ui-persistent-group" class:real-morph={realMorph} class:holding={!!holding} bind:this={area}
  data-modes-dock={$modesDock} inert={$modesDock === 'hidden'}
  style:--group-keyboard="{keyboardInset}px" style:--group-rail-height="{railHeight}px">
  <div class="group-shell" class:rim aria-label={panes.find(item => item.id === pane)?.label ?? label}
    role="region" tabindex="-1" inert={!open} aria-hidden={!open} bind:this={shell}>
    <div class="group-panel" bind:this={panel}>
      <Notch engine={() => motion} steps />
      {#each panes as item (item.id)}
        <div id={paneId(item.id)} class="group-pane" class:peer={peer && pane === item.id}
          hidden={pane !== item.id} use:scrollMemory={item.id}>
          {@render content(item.id)}
        </div>
      {/each}
    </div>
  </div>
  <div class="group-rail" role="group" aria-label={label} bind:this={rail}>
    {#each panes as item (item.id)}
      <button type="button" aria-controls={paneId(item.id)} aria-expanded={open && !holding && pane === item.id}
        onclick={(event) => activate(item.id, event)}>
        {@render item.icon?.()}<span>{item.label}</span>
      </button>
    {/each}
  </div>
</div>

<style>
  .ui-persistent-group {
    --group-gap: 8px;
    --group-safe: max(var(--group-gap),env(safe-area-inset-left,0px),env(safe-area-inset-right,0px));
    --group-width: min(34rem,calc(100dvw - 2 * var(--group-safe)));
    position: fixed; z-index: var(--z-sheet); left:50dvw;
    /* The layout viewport can grow beyond the visible phone after a
       landscape page overflows. Anchor to the dynamic viewport on both axes. */
    top:calc(100dvh - var(--group-keyboard,0px)); translate:-50% -100%;
    width: var(--group-width);
    padding-top:max(16px,calc(env(safe-area-inset-top,0px) + 4px));
    padding-bottom:calc(var(--group-gap) + env(safe-area-inset-bottom,0px));
    pointer-events: none;
  }
  .group-shell,.group-rail {
    bottom:calc(var(--group-gap) + env(safe-area-inset-bottom,0px));
    position: absolute; left:50%; translate:-50%; box-sizing:border-box;
    background:var(--panel);
  }
  .group-shell {
    /* The shell sits on the pad above a separate fixed launcher. Its animated
       bottom is relative to that pad: no launcher or workspace geometry moves. */
    bottom:0; margin-bottom:calc(var(--group-gap) + env(safe-area-inset-bottom,0px));
    width: min(160px,100%); height:var(--group-rail-height); border-radius:calc(var(--group-rail-height) / 2);
    overflow:hidden; overflow:clip;
  }
  .group-shell:not([inert]) { pointer-events:auto; box-shadow:var(--overlay-shadow); }
  /* The rail owns its own shadow; the phone sheet should not reveal a
     second, unclipped shadow when its animated lip settles. */
  :global(:root[data-surface="phone"][data-ui="flat"]) .group-shell:not([inert]) { box-shadow:none; }
  .group-shell::after {
    content:""; position:absolute; inset:0; border:1px solid var(--rim); border-radius:inherit;
    pointer-events:none; opacity:0; transition:opacity .13s ease-out;
  }
  .group-shell.rim::after { opacity:1; }
  .group-shell:global([data-moving]) { contain:layout paint; will-change:clip-path; }
  .group-shell:global([data-moving]) .group-panel { will-change:transform; }
  .group-shell:global([data-moving])::after { opacity:0;transition:none; }
  .group-panel {
    position:absolute; top:0; bottom:calc(var(--group-rail-height) + 4px); left:50%; translate:-50%;
    width:var(--group-width); display:flex; flex-direction:column; min-height:0;
  }
  .group-panel :global(.ui-grab) { display:flex; justify-content:center; flex:none; padding-top:6px; touch-action:none; }
  .group-pane { flex:1; min-height:0; overflow:auto; overscroll-behavior:contain; scrollbar-width:none; }
  .group-pane[hidden] { display:none; }
  .group-pane::-webkit-scrollbar { display:none; }
  .group-rail {
    max-width:100%; display:flex; gap:3px; padding:3px; border:1px solid var(--rim); border-radius:999px;
    box-shadow:var(--overlay-shadow); pointer-events:auto;
  }
  .group-rail button {
    min-width:44px; min-height:44px; border:0; border-radius:999px; padding-inline:12px;
    display:inline-flex; align-items:center; justify-content:center; gap:6px;
    background:none; color:var(--ink); font:inherit; font-weight:650; white-space:nowrap; cursor:pointer;
  }
  .group-rail button[aria-expanded="true"] { background:var(--accent); color:var(--accent-ink); }
  /* Original phone rail and real-box geometry. Keep the painted notch on the
     actual moving edge, the pane reading width fixed, and the pill stationary. */
  .ui-persistent-group.real-morph {
    --group-width:calc(100dvw - 2 * var(--group-safe));
    padding-top:max(0px,calc(env(safe-area-inset-top,0px) + 4px));
  }
  .real-morph .group-shell:global([data-moving]) { contain:none; will-change:auto; }
  .real-morph .group-shell:global([data-moving]) .group-panel { will-change:auto; }
  .real-morph .group-panel { width:100%; bottom:calc(var(--group-rail-height) + 12px); }
  .real-morph .group-pane {
    align-self:center; width:calc(var(--group-width) - 2px); box-sizing:border-box;
    padding:10px 0 var(--group-real-body-padding-bottom,18px); overflow-anchor:none; -webkit-overflow-scrolling:touch;
  }
  .real-morph .group-panel :global(.ui-grab[data-drag-handle] > .ui-notch) { padding:0; }
  .real-morph .group-panel :global(.ui-notch i) {
    width:42px; height:5px; border-radius:3px;
    background:color-mix(in srgb,var(--ink) 24%,transparent); transition:none;
  }
  /* Like the original, the border waits 360ms from the snap itself and
     then fades in, rather than waiting for a separate settled callback. */
  .real-morph .group-shell::after { transition:none; opacity:0; }
  .real-morph .group-shell:not([inert]):global([data-real-stop="compact"]:not([data-dragging]))::after {
    animation:real-compact-outline .13s ease-out .36s both;
  }
  .real-morph .group-shell:not([inert]):global([data-real-stop="expanded"]:not([data-dragging]))::after {
    animation:real-expanded-outline .13s ease-out .36s both;
  }
  @keyframes real-compact-outline { from { opacity:0 } to { opacity:1 } }
  @keyframes real-expanded-outline { from { opacity:0 } to { opacity:1 } }
  @media(prefers-reduced-motion:reduce) {
    .real-morph .group-shell:not([inert]):global([data-real-stop])::after { animation:none; opacity:1; }
  }
  :global(:root[data-motion="reduced"]) .real-morph .group-shell:not([inert]):global([data-real-stop])::after {
    animation:none; opacity:1;
  }
  .real-morph .group-rail { box-shadow:0 8px 28px -16px var(--shadow); }
  .real-morph .group-rail button {
    min-height:44px; height:44px; gap:8px; padding:0 16px;
    font:700 14.5px var(--f-body);
    transition:transform .3s var(--spring),background-color .25s,color .25s;
  }
  .real-morph .group-rail button:active { transform:scale(.95); }
  @media(max-width:380px) {
    .real-morph .group-rail button { padding:0 12px; font-size:13.5px; }
  }
  @media(prefers-reduced-motion:reduce) { .real-morph .group-rail button { transition:none; } }
  :global(:root[data-motion="reduced"]) .real-morph .group-rail button { transition:none; }
  .group-rail button:focus-visible { outline:2px solid var(--accent); outline-offset:1px; }
  .holding :is(.group-shell,.group-rail) { opacity:0; }
  .holding :global(*) { pointer-events:none !important; }

  @media (prefers-reduced-motion:no-preference){
    :global(:root:not([data-motion="reduced"])) .group-pane.peer { animation:group-peer-in .45s var(--ease-out); }
    @keyframes group-peer-in { from{ opacity:.25; translate:0 5px; } }
  }
  :global(:root[data-motion="reduced"]) .group-shell::after { transition:none; }
  @media (prefers-reduced-motion:reduce){ .group-shell::after{transition:none;} }
</style>
