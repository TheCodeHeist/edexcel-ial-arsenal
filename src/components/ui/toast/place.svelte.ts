/* Where the toasts sit right now, shared by toast.ts (which measures the page each time a toast is shown) and
   Toaster.svelte (which places them). In the labs, whose controls run along the bottom, they come from the top;
   everywhere else from the bottom, lifted over whatever is fixed there (the phone's tab bar, the pen's toolbar). */
export const place = $state({ top: false, lift: 0 });
