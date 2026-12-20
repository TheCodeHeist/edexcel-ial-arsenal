/* Toast: a short note that something happened, with an optional Undo (design-system/ui/toast.md).
   import { toast } from '../ui/toast'; toast('Photo removed', { action: { label: 'Undo', run: put back } }); */
export { toast, dismissAll, type ToastOptions, type ToastAction, type ToastHandle } from './toast';
