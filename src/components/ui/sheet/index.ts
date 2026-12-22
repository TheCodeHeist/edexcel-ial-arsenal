/* Sheet: a panel from the side of the screen (design-system/ui/sheet.md). It shares every part with Dialog except
   Content. import * as Sheet from '../ui/sheet'; then <Sheet.Root>, <Sheet.Content side="right">, <Sheet.Header> … */
export { Root, Trigger, Header, Title, Description, Body, Footer, Close } from '../dialog';
export { default as Content } from './Content.svelte';
