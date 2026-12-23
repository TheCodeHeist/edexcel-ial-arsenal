<script lang="ts">
  import { outsideDrawerTap } from './outsideTap';
  import { persistentHeadroom } from './persistentHeadroom';
  import { onMount, untrack, type Snippet } from 'svelte';
  import { Icon } from '../icon';
  import type { IconName } from '../icon/icons';
  import Notch from '../dialog/Notch.svelte';
  import { SHEET_SNAPS, SheetMotion, type SheetSurface } from '../dialog/sheet';
  import '../dialog/dialog.css';
  import { modesDock } from './modesDock';

  let {
    open = $bindable(false), snap = $bindable(0),
    title, children, launcher, launcherIcon, initialSnap, onSnap, dismissible = true,
  }: {
    open?: boolean; snap?: number; title: string;
    children: Snippet; launcher?: Snippet<[open: boolean]>; launcherIcon?: IconName; initialSnap?: () => number;
    onSnap?: (index: number) => void; dismissible?: boolean;
  } = $props();

  const id = $props.id();
  let shell: HTMLElement | undefined = $state(), panel: HTMLElement | undefined = $state();
  let button: HTMLButtonElement | undefined = $state(), caption: HTMLElement | undefined = $state();
  let keyboardInset = $state(0);
  let engine: SheetMotion | null = null;
  let outsideClosing = false;

  const minHeight = 52;
  function makeSurface(node: HTMLElement, body: HTMLElement): SheetSurface {
    let high = minHeight, low = minHeight, fullWidth = 0, pillWidth = 0, maxLip = 0;
    const heightAt = (y: number) => Math.max(minHeight, high - Math.max(0, y));
    const progressAt = (y: number) => Math.min(1, (heightAt(y) - minHeight) / Math.max(1, low - minHeight));
    const widthAt = (y: number) => pillWidth + (fullWidth - pillWidth) * progressAt(y);
    const lipAt = (y: number) => maxLip * progressAt(y);
    const cut = (y: number) => `max(${high - heightAt(y)}px, calc(${high}px - var(--persistent-limit)))`;
    const clip = (y: number) => `inset(${cut(y)} ${(fullWidth - widthAt(y)) / 2}px ${maxLip - lipAt(y)}px round var(--r-xl))`;
    const translated = (y: number) => `translateY(${cut(y)})`;
    const size = (height: number, width: number, lip: number) => {
      node.style.setProperty('--persistent-lip', `${lip}px`);
      node.style.height = `${height + lip}px`;
      node.style.width = `${width}px`;
    };
    return {
      root: node, target: node, presented: () => open, returnsToDock: true,
      measure(pixels) {
        const area = node.parentElement!;
        maxLip = document.documentElement.dataset.surface === 'phone' && document.documentElement.dataset.ui === 'flat' ? 4 : 0;
        const inset = parseFloat(getComputedStyle(area).paddingBottom) || 0;
        const viewport = document.documentElement.clientHeight;
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        fullWidth = Math.min(area.clientWidth, (rem || 16) * 34);
        const fallbackTop = 16;
        const requestedHeight = pixels ? Math.max(...pixels) : viewport;
        const top = persistentHeadroom(area, fallbackTop, Math.max(fallbackTop, viewport - inset - requestedHeight), fullWidth);
        node.style.setProperty('--persistent-headroom', `${top}px`);
        const maximum = Math.max(minHeight + 2, viewport - inset - top);
        const heights = (pixels ?? [maximum]).map((h) => Math.min(maximum, Math.max(minHeight + 1, Math.round(h))));
        high = Math.max(...heights); low = heights[0];
        pillWidth = Math.min(fullWidth, Math.max(112, (caption?.offsetWidth ?? 64) + 44));
        return { offsets: heights.map((h) => high - h), closed: high - minHeight };
      },
      prepare() {
        if (node.hasAttribute('data-moving')) return;
        // Layout is real at the stops only. A moving sheet is a fixed plane
        // whose clip reveals untouched text, with the panel/Notch translated
        // to its visible edge. Hit testing follows the clip, not that plane.
        // Extend only the paint plane. Equal padding and translation leave
        // the launcher, notch and settled scrollport at their prior positions.
        size(high, fullWidth, maxLip);
        node.removeAttribute('data-rim');
        node.setAttribute('data-moving', '');
      },
      place(y) {
        if (!node.hasAttribute('data-moving')) return;
        node.style.clipPath = clip(y);
        body.style.transform = translated(y);
      },
      frame: (y) => ({ clipPath: clip(y) }),
      readFrame: () => ({ clipPath: getComputedStyle(node).clipPath }),
      animateCompanion: (from, to, options) =>
        body.animate([{ transform: translated(from) }, { transform: translated(to) }], options),
      readY() {
        const transform = getComputedStyle(body).transform;
        return transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42;
      },
      held(on) {
        node.toggleAttribute('data-dragging', on);
        if (on) node.removeAttribute('data-rim');
      },
      settled(y) {
        size(heightAt(y), widthAt(y), lipAt(y));
        node.toggleAttribute('data-rim', open && heightAt(y) > minHeight);
        node.removeAttribute('data-moving');
        node.style.removeProperty('clip-path');
        body.style.removeProperty('transform');
      },
    };
  }

  $effect(() => {
    if ($modesDock === 'hidden') open = false;
  });

  // This lifecycle intentionally tracks only presentation and element identity.
  // Geometry and snap updates, including keyboard resize, cannot re-enter it or refocus.
  $effect(() => {
    if (!shell || !panel || !button || !caption) return;
    const box = shell, body = panel;
    const motion = new SheetMotion(makeSurface(box, body), () => ({
      snapPoints: SHEET_SNAPS, snap, dismissible, closeThreshold: 0.3,
      onSnap(index, reason) {
        snap = index;
        if (reason === 'user') onSnap?.(index);
      },
      onDismiss: () => { open = false; },
    }));
    engine = motion;
    untrack(() => motion.park());
    motion.expandWhileTyping((element) => open && body.contains(element));
    return () => { motion.destroy(); if (engine === motion) engine = null; };
  });

  $effect(() => {
    const shown = open;
    if (!shell || !panel || !button || !caption) return;
    untrack(() => {
      if (shown) {
        snap = initialSnap?.() ?? snap;
        engine?.enter();
      } else {
        // A queued focusout must not restore the typing stop over the closed pill.
        engine?.forgetTypingRestore();
        if (!outsideClosing && $modesDock !== 'hidden' && panel?.contains(document.activeElement)) button?.focus({ preventScroll: true });
        outsideClosing = false;
        engine?.measure();
        void engine?.exit();
      }
    });
  });

  $effect(() => {
    const owner = shell;
    if (!open || !dismissible || !owner) return;
    return outsideDrawerTap(el => owner.contains(el), () => {
      if (!open) return;
      outsideClosing = true;
      open = false;
    });
  });

  onMount(() => {
    const viewport = window.visualViewport;
    let queued = false, disposed = false;
    function updateViewport() {
      if (queued || disposed) return;
      queued = true;
      // DOM teardown can synchronously dispatch focusout inside Svelte's
      // render effect. Sample settled focus only after that transaction.
      queueMicrotask(() => {
        queued = false;
        if (disposed) return;
        keyboardInset = viewport && open && panel?.contains(document.activeElement)
          ? Math.max(0, document.documentElement.clientHeight - viewport.height - viewport.offsetTop)
          : 0;
      });
    }
    viewport?.addEventListener('resize', updateViewport);
    viewport?.addEventListener('scroll', updateViewport);
    document.addEventListener('focusin', updateViewport);
    document.addEventListener('focusout', updateViewport);
    return () => {
      disposed = true;
      viewport?.removeEventListener('resize', updateViewport);
      viewport?.removeEventListener('scroll', updateViewport);
      document.removeEventListener('focusin', updateViewport);
      document.removeEventListener('focusout', updateViewport);
    };
  });

  function escape(e: KeyboardEvent) {
    if (!open || !dismissible || e.key !== 'Escape' || e.defaultPrevented) return;
    const target = e.target;
    if (!(target instanceof Node) || !shell?.contains(target)) return;
    e.preventDefault();
    open = false;
    button?.focus({ preventScroll: true });
  }
</script>

{#snippet launcherContent(shown: boolean)}
  {#if !shown && launcherIcon}<Icon name={launcherIcon} width="18" height="18" stroke-width="1.8" focusable="false" />{/if}
  {#if launcher}{@render launcher(shown)}{:else}{shown ? 'Done' : title}{/if}
{/snippet}

<svelte:window onkeydown={escape} />

<div class="ui-persistent-area" data-modes-dock={$modesDock} inert={$modesDock === 'hidden'}
  style:--persistent-keyboard={`${keyboardInset}px`}>
  <div class="ui-persistent" class:open bind:this={shell}>
    <span class="ui-persistent-caption" class:icon-label={!!launcherIcon} aria-hidden="true" inert bind:this={caption}>
      {@render launcherContent(false)}
    </span>
    <button type="button" class="ui-persistent-launcher" bind:this={button} aria-controls={id}
      aria-expanded={open} onclick={() => { open = !open; }}>
      <span class:icon-label={!open && !!launcherIcon}>{@render launcherContent(open)}</span>
    </button>
    <section class="ui-persistent-panel" {id} aria-label={title} inert={!open} bind:this={panel}>
      <Notch engine={() => engine} steps />
      <div class="ui-persistent-body">{@render children()}</div>
    </section>
  </div>
</div>

<style>
  .ui-persistent-area {
    --persistent-gap: 8px;
    --persistent-side: max(var(--persistent-gap), env(safe-area-inset-left, 0px), env(safe-area-inset-right, 0px));
    position:fixed; z-index:var(--z-sheet);
    /* Use the visible viewport, even when wider page content makes the fixed
       layout viewport bigger. Equal side clearance keeps the pill centered. */
    left:50dvw; width:calc(100dvw - 2 * var(--persistent-side));
    top:calc(100dvh - var(--persistent-keyboard, 0px)); translate:-50% -100%;
    display:flex; justify-content:center;
    padding-bottom:calc(var(--persistent-gap) + env(safe-area-inset-bottom, 0px));
    pointer-events:none;
  }
  .ui-persistent {
    --persistent-limit:max(52px, calc(100dvh - var(--persistent-keyboard, 0px) - env(safe-area-inset-bottom, 0px) - var(--persistent-gap) - var(--persistent-headroom, 16px)));
    position:relative; box-sizing:border-box; height:52px; min-height:52px; max-height:calc(var(--persistent-limit) + var(--persistent-lip,0px));
    padding-block-end:var(--persistent-lip,0px); translate:0 var(--persistent-lip,0px);
    width:max-content; max-width:min(100%, 34rem); display:grid; grid-template-rows:minmax(0, 1fr) 52px;
    overflow:hidden; border:1px solid var(--rim); border-radius:var(--r-xl);
    background:var(--panel); box-shadow:var(--overlay-shadow); pointer-events:auto;
  }
  .ui-persistent:global([data-moving]) {
    max-height:none; overflow:clip; contain:layout paint;
    will-change:clip-path;
  }
  .ui-persistent:global([data-moving]) .ui-persistent-panel { will-change:transform; }
  .ui-persistent-caption { position:absolute; visibility:hidden; white-space:nowrap; }
  .ui-persistent-launcher {
    grid-row:2; min-width:0; padding-inline:12px; border:0; background:none;
    color:var(--ink); font:inherit; font-weight:650; cursor:pointer;
  }
  .ui-persistent-launcher span { display:inline-block; white-space:nowrap; }
  .ui-persistent .icon-label { display:inline-flex; align-items:center; gap:6px; vertical-align:middle; }
  .ui-persistent-launcher:focus-visible { outline:2px solid var(--accent); outline-offset:-4px; }
  .ui-persistent-panel { grid-row:1; min-height:0; display:flex; flex-direction:column; overflow:hidden; }
  .ui-persistent-panel :global(.ui-grab) { display:flex; justify-content:center; flex:none; padding-top:6px; touch-action:none; }
  .ui-persistent-body { min-height:0; overflow:auto; overscroll-behavior:contain; scrollbar-width:none; }
  .ui-persistent-body::-webkit-scrollbar { display:none; }
  .ui-persistent:not(.open) .ui-persistent-panel { pointer-events:none; }
  .ui-persistent.open .ui-persistent-launcher { border-block-start:1px solid var(--rim); }
  /* The original phone sheet paints its solid lip, not an extra shadow.
     Keep the outer edge in one plane and fade its rim in after the snap. */
  :global(:root[data-surface="phone"][data-ui="flat"]) .ui-persistent { border-width:0; box-shadow:none; }
  :global(:root[data-surface="phone"][data-ui="flat"]) .ui-persistent::after {
    content:""; position:absolute; inset:0; border:1px solid var(--rim); border-radius:inherit;
    pointer-events:none; opacity:1; transition:opacity .13s ease-out;
  }
  :global(:root[data-surface="phone"][data-ui="flat"]) .ui-persistent:global([data-moving])::after { opacity:0; transition:none; }
  :global(:root[data-surface="phone"][data-ui="flat"]) .ui-persistent.open .ui-persistent-launcher { border-block-start-color:transparent; }
  :global(:root[data-surface="phone"][data-ui="flat"]) .ui-persistent.open:global([data-rim]) .ui-persistent-launcher {
    border-block-start-color:var(--rim); transition:border-color .13s ease-out;
  }
  @media (prefers-reduced-motion:reduce) {
    :global(:root[data-surface="phone"][data-ui="flat"]) .ui-persistent::after,
    :global(:root[data-surface="phone"][data-ui="flat"]) .ui-persistent.open:global([data-rim]) .ui-persistent-launcher { transition:none; }
  }
</style>
