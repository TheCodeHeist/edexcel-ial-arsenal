import { getSurface, initSurface, onSurface } from './surface';

/** A phone: where the labs use their phone drawers. */
export const isNextPhone = () => getSurface().surface === 'phone';

/** Use inside onMount; follows the device surface. */
export function watchNextPhone(listener: (active: boolean) => void): () => void {
  initSurface();
  const sync = () => listener(isNextPhone());
  const stop = onSurface(sync);
  sync();
  return stop;
}
