import { getLayout, initLayout, onLayout } from './layoutChoice';
import { getSurface, initSurface, onSurface } from './surface';

/** Use inside onMount; follows the site's saved layout and device surface. */
export function watchNextPhone(listener: (active: boolean) => void): () => void {
  initLayout();
  initSurface();
  const sync = () => listener(getLayout() === 'next' && getSurface().surface === 'phone');
  const stopLayout = onLayout(sync), stopSurface = onSurface(sync);
  sync();
  return () => { stopLayout(); stopSurface(); };
}
