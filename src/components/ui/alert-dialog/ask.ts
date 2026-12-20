/* ask(): the site's "Are you sure?", in place of the browser's confirm() (design-system/ui/alert-dialog.md).
   It opens an AlertDialog and resolves true if the student goes ahead, false for every way of backing out.

     import { ask } from '../ui/alert-dialog';
     if (!(await ask({ title: 'Make a big PDF?', description: '…', confirm: 'Make the PDF' }))) return;

   Before reaching for it, ask whether the action can be undone instead. If it can, just do it and show a toast with
   Undo (ui/toast): that's one tap fewer for every student who meant it. ask() is for what can't be taken back, or
   what is slow or leaves the page.

   The window is a Svelte component mounted for the one question, so plain TS (lib code, Astro scripts) can use it
   too. Svelte is loaded only when a question is asked. */

export interface AskOptions {
  title: string;
  description?: string;
  /** the go-ahead button: say what it does */
  confirm: string;
  cancel?: string;
  tone?: 'default' | 'danger';
}

/** How long after closing the window is taken out: past its exit (a sheet sliding away is the longest). */
const GONE_AFTER = 700;

export async function ask(opts: AskOptions): Promise<boolean> {
  const [{ mount, unmount }, { default: AlertDialog }] = await Promise.all([import('svelte'), import('./AlertDialog.svelte')]);
  return new Promise<boolean>((resolve) => {
    const host = document.createElement('div');
    document.body.append(host);
    let app: ReturnType<typeof mount> | null = null;
    const done = (ok: boolean) => {
      resolve(ok);
      setTimeout(() => { if (app) void unmount(app); host.remove(); }, GONE_AFTER);
    };
    app = mount(AlertDialog, {
      target: host,
      props: { ...opts, open: true, onConfirm: () => done(true), onCancel: () => done(false) },
    });
  });
}
