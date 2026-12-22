/* Sidebar: windows docked beside the page (design-system/ui/sidebar.md).
   import * as Sidebar from '../ui/sidebar'; <Sidebar.Resize edge="right" … />, Sidebar.dock(…), Sidebar.resizer(…). */
export { default as Resize } from './Resize.svelte';
export { DOCK_MIN, roomFor, dock, lineUp, resizer, type Edge, type Resizer } from './dock';
