/* Question card: one exam question as printed, wherever questions show (design-system/ui/question-card.md).
   Svelte: import * as QuestionCard from '../blocks/question-card'; then <QuestionCard.Root>, .Head, .Crops, .Part,
   .Topics, .MarkScheme, .Sizer. Astro pages import the .astro files of the same names. */
export { default as Root } from './Root.svelte';
export { default as Head } from './Head.svelte';
export { default as Crops } from './Crops.svelte';
export { default as Part } from './Part.svelte';
export { default as Topics } from './Topics.svelte';
export { default as MarkScheme } from './MarkScheme.svelte';
export { default as Sizer } from './Sizer.svelte';
export { cropAttrs, partAlt, marksText, type CropLike, type MsPart, type TopicLike } from './crop';
