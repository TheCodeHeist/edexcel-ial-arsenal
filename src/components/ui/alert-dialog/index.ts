/* Alert Dialog: one question before something that can't be undone (design-system/ui/alert-dialog.md).
   Usually: import { ask } from '../ui/alert-dialog'; if (await ask({ … })) … */
export { default as AlertDialog } from './AlertDialog.svelte';
export { ask, type AskOptions } from './ask';
