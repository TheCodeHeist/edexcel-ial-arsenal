/** Close a nonmodal New Design phone drawer only after a real tap outside.
 *  Do not intercept the stage: its own click, focus or native overlay wins. */
export function outsideDrawerTap(
  inside: (target: Element) => boolean,
  dismiss: () => void,
): () => void {
  const { surface, ui } = document.documentElement.dataset;
  if (surface !== 'phone' || ui !== 'flat') return () => {};

  const topLayer = () => !!document.querySelector('dialog[open]')
    || (CSS.supports('selector(:popover-open)') && !!document.querySelector(':popover-open:not([role=tooltip]):not(.ui-tooltip)'));
  let press: { id: number; x: number; y: number; ended: boolean } | undefined;
  let queued: ReturnType<typeof setTimeout> | undefined;
  const target = (e: Event) => e.composedPath().find((n): n is Element => n instanceof Element);
  const clear = () => { press = undefined; };
  function down(e: PointerEvent) {
    clear();
    const el = target(e);
    if (!e.isTrusted || !e.isPrimary || e.button !== 0 || !el || inside(el) || topLayer()) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, ended: false };
  }
  function moved(e: PointerEvent) {
    if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) clear();
  }
  function up(e: PointerEvent) {
    moved(e);
    if (!press || e.pointerId !== press.id) return;
    const el = target(e);
    if (!el || inside(el) || topLayer()) { clear(); return; }
    press.ended = true;
  }
  function click(e: MouseEvent) {
    const wasTap = press?.ended;
    clear();
    const el = target(e);
    if (!wasTap || !e.isTrusted || !e.detail || !el || inside(el) || topLayer()) return;
    // Wait for the tapped control to handle this click before closing. It may
    // have opened a modal, or opened/closed the drawer itself, in the meantime.
    queued = setTimeout(() => { if (!topLayer()) dismiss(); }, 0);
  }
  window.addEventListener('pointerdown', down, true);
  window.addEventListener('pointermove', moved, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', clear, true);
  window.addEventListener('scroll', clear, true);
  window.addEventListener('click', click, true);
  return () => {
    clearTimeout(queued);
    window.removeEventListener('pointerdown', down, true);
    window.removeEventListener('pointermove', moved, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', clear, true);
    window.removeEventListener('scroll', clear, true);
    window.removeEventListener('click', click, true);
  };
}
