<script lang="ts">
  import { onMount, untrack, type Snippet } from 'svelte';
  import Notch from '../dialog/Notch.svelte';
  import { SheetMotion, type SnapPoint, type SheetSurface } from '../dialog/sheet';
  import '../dialog/dialog.css';

  let {
    open = $bindable(false), snap = $bindable(0), snapPoints = [0.56, 0.92],
    title, children, launcher, initialSnap, onSnap, dismissible = true,
  }: {
    open?: boolean; snap?: number; snapPoints?: readonly SnapPoint[]; title: string;
    children: Snippet; launcher?: Snippet<[open: boolean]>; initialSnap?: () => number;
    onSnap?: (index: number) => void; dismissible?: boolean;
  } = $props();

  const id = $props.id();
  let shell: HTMLElement | undefined = $state(), panel: HTMLElement | undefined = $state();
  let button: HTMLButtonElement | undefined = $state(), caption: HTMLElement | undefined = $state();
  let keyboardInset = $state(0);
  let engine: SheetMotion | null = null;

  const minHeight = 52;
  function makeSurface(node: HTMLElement): SheetSurface {
    let high = minHeight, low = minHeight, fullWidth = 0, pillWidth = 0, closed = 0;
    const pose = (y: number) => {
      const height = Math.max(minHeight, high - y);
      const span = Math.max(1, low - minHeight);
      const progress = Math.min(1, (height - minHeight) / span);
      return { height: `${height}px`, width: `${pillWidth + (fullWidth - pillWidth) * progress}px` };
    };
    return {
      root: node, target: node, presented: () => open,
      measure(pixels) {
        const root = node.parentElement!;
        const gap = root.getBoundingClientRect().width;
        const inset = parseFloat(getComputedStyle(root).paddingBottom) || 0;
        const maximum = Math.max(minHeight + 2, document.documentElement.clientHeight - inset - 16);
        const heights = (pixels?.length ? pixels : [maximum]).map((h) => Math.min(maximum, Math.max(minHeight + 1, h)));
        high = Math.max(...heights); low = heights[0];
        fullWidth = gap;
        pillWidth = Math.min(fullWidth, Math.max(112, (caption?.offsetWidth ?? 64) + 44));
        closed = high - minHeight;
        return { offsets: heights.map((h) => high - h), closed };
      },
      place(y) { Object.assign(node.style, pose(y)); },
      frame: pose,
      held(on) { node.toggleAttribute('data-dragging', on); },
    };
  }

  // This lifecycle intentionally tracks only presentation and element identity.
  // Geometry and snap updates, including keyboard resize, cannot re-enter it or refocus.
  $effect(() => {
    if (!shell || !panel || !button || !caption) return;
    const box = shell, body = panel;
    const motion = new SheetMotion(makeSurface(box), () => ({
      snapPoints, snap, dismissible, closeThreshold: 0.3,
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
        if (panel?.contains(document.activeElement)) button?.focus({ preventScroll: true });
        engine?.measure();
        void engine?.exit();
      }
    });
  });

  onMount(() => {
    const viewport = window.visualViewport;
    function updateViewport() {
      keyboardInset = viewport && panel?.contains(document.activeElement)
        ? Math.max(0, document.documentElement.clientHeight - viewport.height - viewport.offsetTop)
        : 0;
    }
    viewport?.addEventListener('resize', updateViewport);
    viewport?.addEventListener('scroll', updateViewport);
    document.addEventListener('focusin', updateViewport);
    document.addEventListener('focusout', updateViewport);
    return () => {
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

<svelte:window onkeydown={escape} />

<div class="ui-persistent-area" style:--persistent-keyboard={`${keyboardInset}px`}>
  <div class="ui-persistent" class:open bind:this={shell}>
    <button type="button" class="ui-persistent-launcher" bind:this={button} aria-controls={id}
      aria-expanded={open} onclick={() => { open = !open; }}>
      <span bind:this={caption}>{#if launcher}{@render launcher(open)}{:else}{open ? 'Done' : title}{/if}</span>
    </button>
    <section class="ui-persistent-panel" {id} aria-label={title} inert={!open} bind:this={panel}>
      <Notch engine={() => engine} steps={snapPoints.length > 1} />
      <div class="ui-persistent-body">{@render children()}</div>
    </section>
  </div>
</div>

<style>
  .ui-persistent-area {
    --persistent-gap: 8px;
    position:fixed; z-index:var(--z-sheet);
    inset-inline: max(var(--persistent-gap), env(safe-area-inset-left, 0px))
      max(var(--persistent-gap), env(safe-area-inset-right, 0px));
    inset-block-end: var(--persistent-keyboard, 0px);
    display:flex; justify-content:center;
    padding-bottom:calc(var(--persistent-gap) + env(safe-area-inset-bottom, 0px));
    pointer-events:none;
  }
  .ui-persistent {
    box-sizing:border-box; height:52px; min-height:52px; max-height:calc(100dvh - var(--persistent-keyboard, 0px) - 24px);
    width:max-content; max-width:min(100%, 34rem); display:grid; grid-template-rows:minmax(0, 1fr) 52px;
    overflow:hidden; border:1px solid var(--rim); border-radius:var(--r-xl, 24px);
    background:var(--panel); box-shadow:var(--overlay-shadow); pointer-events:auto;
  }
  .ui-persistent-launcher {
    grid-row:2; min-width:0; padding-inline:12px; border:0; background:none;
    color:var(--ink); font:inherit; font-weight:650; cursor:pointer;
  }
  .ui-persistent-launcher span { display:inline-block; white-space:nowrap; }
  .ui-persistent-launcher:focus-visible { outline:2px solid var(--accent); outline-offset:-4px; }
  .ui-persistent-panel { grid-row:1; min-height:0; display:flex; flex-direction:column; overflow:hidden; }
  .ui-persistent-panel :global(.ui-grab) { display:flex; justify-content:center; flex:none; padding-top:6px; touch-action:none; }
  .ui-persistent-body { min-height:0; overflow:auto; overscroll-behavior:contain; scrollbar-width:none; }
  .ui-persistent-body::-webkit-scrollbar { display:none; }
  .ui-persistent:not(.open) .ui-persistent-panel { pointer-events:none; }
  .ui-persistent.open .ui-persistent-launcher { border-block-start:1px solid var(--rim); }
</style>
