import { writable } from 'svelte/store';
import './modes-dock.css';

const state = writable<'hidden' | 'returning' | undefined>(undefined);
export const modesDock = { subscribe: state.subscribe };
let owner: object | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

export function coverModesDock(header: object) {
  clearTimeout(timer);
  owner = header;
  state.set('hidden');
}

export function revealModesDock(header: object) {
  if (owner !== header) return;
  clearTimeout(timer);
  state.set('returning');
  // Keep the CSS animation alive even when the native modal finishes its own exit sooner.
  timer = setTimeout(() => resetModesDock(header), 360);
}

export function resetModesDock(header: object) {
  if (owner !== header) return;
  clearTimeout(timer);
  owner = undefined;
  state.set(undefined);
}
