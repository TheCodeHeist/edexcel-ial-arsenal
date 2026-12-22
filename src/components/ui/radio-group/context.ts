/* What a Radio Group shares with its items: the chosen value and a way to choose. */
import { getContext, setContext } from 'svelte';

const KEY = Symbol('radio-group');
export type RadioCtx = { readonly value: string | undefined; readonly first: string | undefined; select: (v: string, click?: boolean) => void; register: (v: string) => void };
export const setRadio = (c: RadioCtx) => setContext(KEY, c);
export const getRadio = () => getContext<RadioCtx>(KEY);
