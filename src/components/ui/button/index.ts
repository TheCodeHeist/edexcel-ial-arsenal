/* Button (design-system/ui/button.md). Svelte: import { Button } from '../ui/button'. Astro: import Button from
   '…/ui/button/Button.astro'. Plain TS, or another primitive's trigger: buttonClass({ variant, size }). */
export { default as Button } from './Button.svelte';
export { buttonClass, type ButtonVariant, type ButtonSize } from './variants';
