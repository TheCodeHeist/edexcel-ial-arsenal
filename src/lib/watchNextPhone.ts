import { getSurface, initSurface, onSurface } from './surface';

/** Whether this page is drawn on the redesign's shell (Shell.astro). It goes by the page itself, not by the design the
    student once picked: a page never changes shell while it's open, and a saved "classic" must not bring Classic's
    phone controls into the new shell. */
export const inShell = () => typeof document !== 'undefined' && document.documentElement.dataset.ui === 'flat';

/** A phone, on the redesign's shell: where the labs use their phone drawers. */
export const isNextPhone = () => inShell() && getSurface().surface === 'phone';

/** Use inside onMount; follows the device surface. */
export function watchNextPhone(listener: (active: boolean) => void): () => void {
  initSurface();
  const sync = () => listener(isNextPhone());
  const stop = onSurface(sync);
  sync();
  return stop;
}
