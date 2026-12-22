/* Resizable (design-system/ui/resizable.md): the site's only resizable panes are the docked side windows (the
   question list, Kernel, the booklet), and their handle is the sidebar's. This name points at it, so nobody builds
   a second drag handle. import { Handle } from '../ui/resizable'. */
export { Resize as Handle } from '../sidebar';
