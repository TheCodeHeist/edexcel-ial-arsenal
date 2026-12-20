/* Popover: a small window beside the button that opened it, and a bottom sheet on a phone
   (design-system/ui/popover.md). import * as Popover from '../ui/popover'; then <Popover.Root>, <Popover.Trigger>,
   <Popover.Content>, <Popover.Close>. Plain-HTML cards use openPopover() from popover.ts. */
export { default as Root } from './Root.svelte';
export { default as Trigger } from './Trigger.svelte';
export { default as Content } from './Content.svelte';
export { default as Close } from './Close.svelte';
export { openPopover, placePopover, type PopoverHandle, type PopoverOptions, type PopoverSide, type PopoverAlign } from './popover';
