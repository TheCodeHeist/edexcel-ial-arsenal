<script lang="ts">
  /* The dialog itself: a native <dialog> opened with showModal(), so it sits in the browser's top layer above every
     bar and window (no z-index to manage, no stacking trap), the page behind is inert, and Escape works everywhere.
     On top of that this part handles what every dialog on the site needs, once:
     - the page behind stops scrolling, and focus goes back to what opened the dialog when it closes;
     - a tap on the dimmed backdrop closes it, and it fades (or slides) away before it goes;
     - on a phone it becomes a bottom sheet, and kind="drawer" (Drawer.Content) always is one: it moves with
       sheet.ts (snap points, a notch to drag, tap or arrow-key, flick to close);
     - the content only exists while it's open, so it is built fresh each time.
     Size and alignment are props; the look comes from the overlay tokens in tokens.css (dialog.css). */
  import { tick, untrack, type Snippet } from 'svelte';
  import { useDialog, lockScroll, sheetForm } from './context.svelte';
  import Notch from './Notch.svelte';
  import { SheetMotion, dialogSurface, calmPhoneDrawers, contentOpeningPlan, openingSnap, SHEET_SNAPS, type SnapPoint } from './sheet';
  import type { HTMLDialogAttributes } from 'svelte/elements';

  let {
    label, size = 'md', align = 'top', kind = 'dialog', snapPoints, snap = $bindable(0), dismissible = true,
    closeThreshold = 0.3, fitInitialSnap = false, sheetPreset, onEscape, onClosed, syncSheetScrim = false, class: cls = '', behind, children, ...rest
  }: Omit<HTMLDialogAttributes, 'class' | 'children' | 'open'> & {
    /** what a screen reader announces, when the dialog has no <Dialog.Title> */
    label?: string;
    /** width on a wide screen: sm 540px, md 680px, lg 860px */
    size?: 'sm' | 'md' | 'lg';
    /** where a Dialog sits on a wide screen: near the top (lists that grow, like search) or in the middle */
    align?: 'top' | 'center';
    /** 'drawer' is always a bottom sheet; Drawer.Content sets it */
    kind?: 'dialog' | 'drawer';
    /** sheet form only: the heights it rests at, lowest first, as a share of the screen (0.5) or pixels ('320px').
        Leave it out for the usual two: half the screen, and nearly all of it (SHEET_SNAPS). */
    snapPoints?: readonly SnapPoint[];
    /** sheet form only: which snap point it opens at and is at (an index into snapPoints); bind it to follow it */
    snap?: number;
    /** Opt-in for a short, bounded sheet: use the natural content height as the lower stop when it fits. */
    fitInitialSnap?: boolean;
    /** Calm 360ms enter/exit and a dark dimmer synchronized with the sheet. Default is unchanged. */
    sheetPreset?: 'calm-dim';
    /** false: no closing by backdrop, Escape or swipe; only its own buttons close it */
    dismissible?: boolean;
    /** sheet form only: how far below the lowest snap point (0 to 1) a drag must go to close it */
    closeThreshold?: number;
    /** return true if Escape was used for something inside (clearing a search), so the dialog stays open */
    onEscape?: () => boolean | void;
    /** Called once after the native top layer is released and opener focus restored. */
    onClosed?: () => void;
    /** Keep the scrim in step with this sheet's movement instead of its independent CSS fade. */
    syncSheetScrim?: boolean;
    class?: string;
    /** Decoration over the dimmed page and behind the window. It can't be clicked and isn't read out. */
    behind?: Snippet;
    children: Snippet;
  } = $props();

  const ctx = useDialog('Content');
  let el = $state<HTMLDialogElement>();
  let box = $state<HTMLDivElement>();
  let shown = $state(false);
  let engine: SheetMotion | null = null;
  let unlock: (() => void) | null = null;
  let back: HTMLElement | null = null;
  let closing = false;
  let exitVersion = 0;
  let releasedEarly = false;
  let downOnBackdrop = false;
  let fitPoints = $state<readonly SnapPoint[]>();
  let releaseFit: (() => void) | undefined;
  const defaultPoints = $derived(snapPoints ?? SHEET_SNAPS);
  const points = $derived(fitPoints ?? defaultPoints);
  const multi = $derived(points.length > 1);
  let phoneDrawerMotion = $state(false);
  let phoneStandardMotion = $state(false);
  const calmMotion = $derived(phoneStandardMotion || sheetPreset === 'calm-dim');
  const syncScrim = $derived(syncSheetScrim || calmMotion);

  const config = () => ({
    snapPoints: points, snap, dismissible, closeThreshold, modalMotion: calmMotion ? 'calm' as const : undefined,
    releaseOnDismiss: phoneStandardMotion,
    onSnap: (i: number) => { snap = i; },
    onDismiss: () => { ctx.open = false; },
  });

  const reduced = () =>
    document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

  function releaseInteraction() {
    unlock?.();
    unlock = null;
    if (el?.open) el.close();
    // Do this once, at dismissal; a later click in the page must keep its focus.
    if (back?.isConnected) back.focus({ preventScroll: true });
    back = null;
  }

  function finish() {
    engine?.destroy();
    engine = null;
    releaseFit?.();
    releaseFit = undefined;
    fitPoints = undefined;
    shown = false;
    closing = false;
    if (!releasedEarly) releaseInteraction();
    if (el) { delete el.dataset.exitVisual; el.inert = false; el.removeAttribute('aria-hidden'); }
    releasedEarly = false;
    onClosed?.();
  }

  function fadeOut(b: HTMLElement): Promise<void> {
    el?.style.setProperty('--ui-scrim-o', '0');
    if (reduced()) return Promise.resolve();
    return b.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.97)' }], { duration: 140, easing: 'ease-in' })
      .finished.then(() => undefined, () => undefined);
  }

  $effect(() => {
    const dlg = el, b = box;
    if (!dlg || !b) return;
    if (ctx.open) {
      if (dlg.open) return;
      if (closing) { ++exitVersion; finish(); }
      back = document.activeElement as HTMLElement | null;
      shown = true;
      const sheet = sheetForm(kind);
      phoneStandardMotion = sheet && calmPhoneDrawers();
      phoneDrawerMotion = kind === 'drawer' && phoneStandardMotion;
      if (sheet) b.style.transform = 'translateY(110%)';
      if (sheet && syncScrim) dlg.style.setProperty('--ui-scrim-o', '0');
      else dlg.style.removeProperty('--ui-scrim-o');
      dlg.showModal();
      unlock = lockScroll();
      function prepareSheet(fit: boolean) {
        if (fit) {
          const updateFit = (opening: boolean) => untrack(() => {
            const keepFull = !opening && snap === points.length - 1;
            const plan = contentOpeningPlan(defaultPoints, b!);
            fitPoints = plan.points;
            snap = keepFull ? plan.points.length - 1 : plan.snap;
          });
          updateFit(true);
          // Update the geometry before the engine's resize listener reads the stops.
          const resize = () => { if (!closing) updateFit(false); };
          window.addEventListener('resize', resize);
          releaseFit = () => window.removeEventListener('resize', resize);
        } else untrack(() => { snap = openingSnap(points, snap); });
        engine = new SheetMotion(dialogSurface(dlg!, b!, syncScrim), config);
        engine.expandWhileTyping((n) => b!.contains(n));
      }
      if (sheet && !fitInitialSnap) prepareSheet(false);
      void tick().then(() => {
        if (!ctx.open || !dlg.open || closing) return;
        // Opt-in measurements need the rendered content, before the first frame at a snap.
        if (sheet && !engine && fitInitialSnap) prepareSheet(true);
        focusFirst(b, sheet);
        engine?.enter();
      });
    } else if (dlg.open && !closing) {
      closing = true;
      const version = ++exitVersion;
      const exit = engine ? engine.exit() : fadeOut(b);
      if (phoneStandardMotion && engine) {
        // The visual shell can keep painting in the document after native modal
        // dismissal. Remove it from hit testing and accessibility first.
        releasedEarly = true;
        dlg.dataset.exitVisual = '';
        dlg.inert = true;
        dlg.setAttribute('aria-hidden', 'true');
        releaseInteraction();
      }
      void exit.then(() => { if (version === exitVersion) finish(); });
    }
  });

  // if the page swaps (soft navigation) while it's open, let the page scroll again
  $effect(() => () => { engine?.destroy(); releaseFit?.(); unlock?.(); });

  /* showModal() picks its focus before the content has rendered, so it lands on the notch or on nothing. Once the
     content is there, focus what asked for it (data-autofocus: the attribute, not autofocus, so the browser doesn't act
     on it by itself), else the first control (usually Close), else the box. A sheet always focuses itself, so a search
     box in it doesn't bring up the keyboard (and raise the sheet) before the student has tapped it. */
  const FOCUSABLE = 'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  function focusFirst(b: HTMLElement, sheet: boolean) {
    const pick = sheet ? null : b.querySelector<HTMLElement>('[data-autofocus]')
      ?? [...b.querySelectorAll<HTMLElement>(FOCUSABLE)].find((n) => !n.classList.contains('ui-notch'));
    (pick ?? b).focus({ preventScroll: true });
  }

  /* Escape is handled on keydown, not through the dialog's cancel event: Chrome stops sending cancel after one has
     been prevented until the page sees another click or key, so a dialog whose Escape goes back a step first (the
     search palette clears its box, then closes) would stop working. Preventing the keydown keeps the browser out of
     it. cancel still comes for what isn't a key, like Android's back gesture: that just closes it. */
  function escapeKey(e: KeyboardEvent) {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
    e.preventDefault();
    if (onEscape?.() === true || !dismissible) return;
    ctx.open = false;
  }

  function cancel(e: Event) {
    e.preventDefault();
    if (dismissible) ctx.open = false;
  }

</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={el} class="ui-dialog" data-kind={kind} data-size={size} data-align={align} data-sync-sheet-scrim={syncScrim ? '' : undefined} data-sheet-preset={sheetPreset ?? (phoneDrawerMotion ? 'calm-dim' : undefined)} {...rest}
  aria-label={label}
  aria-labelledby={label || !ctx.hasTitle ? undefined : ctx.titleId}
  aria-describedby={ctx.hasDescription ? ctx.descriptionId : undefined}
  oncancel={cancel}
  onkeydown={escapeKey}
  onclose={() => { if (el?.open || releasedEarly) return; ctx.open = false; if (shown) finish(); }}
  onpointerdown={(e) => { downOnBackdrop = e.target === el; }}
  onclick={(e) => { if (downOnBackdrop && e.target === el && dismissible) ctx.open = false; downOnBackdrop = false; }}>
  {#if behind && shown}<div class="ui-dialog-behind" aria-hidden="true">{@render behind()}</div>{/if}
  <div bind:this={box} class="ui-dialog-box {cls}" tabindex="-1" data-snaps>
    <Notch engine={() => engine} steps={multi} />
    {#if shown}{@render children()}{/if}
  </div>
</dialog>
