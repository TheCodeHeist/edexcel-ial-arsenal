/* Drawer: a panel that slides up from the bottom of the screen, for choices and tools that belong with the page
   (design-system/ui/drawer.md). It shares every part with Dialog except Content.
   import * as Drawer from '../ui/drawer'; then <Drawer.Root>, <Drawer.Content>, <Drawer.Header> … */
export { Root, Trigger, Header, Title, Description, Body, Footer, Close } from '../dialog';
export { default as Content } from './Content.svelte';
/* For a docked panel that is not a dialog (the labs' phone panels in SimWorkspace): the same notch and the same
   engine, driving a surface of its own. */
export { default as Notch } from '../dialog/Notch.svelte';
export { SheetMotion, type SheetSurface, type SheetConfig, type SnapPoint } from '../dialog/sheet';

export { default as Persistent } from './Persistent.svelte';
export { default as PersistentGroup } from './PersistentGroup.svelte';
export { default as SimControls } from './SimControls.svelte';
