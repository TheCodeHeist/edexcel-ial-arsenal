/* Credit note block (design-system/ui/credit-note.md). Astro pages import CreditNote.astro and Sources.astro;
   Svelte code that needs the names (a PDF footer, Kernel) reads PAPER_SOURCES. */
export { PAPER_SOURCES } from './sources';
export { creditClass, type CreditVariant } from './variants';
