/* Input: one line to type in (design-system/ui/input.md). import { Input } from '../ui/input'. In Astro:
   import Input from '…/ui/input/Input.astro'. fieldClass() is the shared look of Input, Textarea and Native Select. */
export { default as Input } from './Input.svelte';
export { fieldClass, type FieldSize } from './variants';
