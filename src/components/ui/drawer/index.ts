/* Drawer: a panel that slides up from the bottom of the screen, for choices and tools that belong with the page
   (design-system/ui/drawer.md). It shares every part with Dialog except Content.
   import * as Drawer from '../ui/drawer'; then <Drawer.Root>, <Drawer.Content>, <Drawer.Header> … */
export { Root, Trigger, Header, Title, Description, Body, Footer, Close } from '../dialog';
export { default as Content } from './Content.svelte';
