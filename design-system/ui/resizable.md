# Resizable

The site's only resizable panes are the docked side windows (the question list, Kernel, the booklet), and their
drag handle is the sidebar's: `import { Handle } from '../ui/resizable'` is `Sidebar.Resize` (see
[sidebar.md](sidebar.md)). It is keyboard-operable (arrow keys), remembers the width, and never squeezes the page
below its minimum. A hand-built `role="separator"` fails the build.
