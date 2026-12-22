<script lang="ts">
  /* The one toast region. toast.ts mounts it the first time a toast is shown, inside a top-layer element outside
     <body>, so no page swap removes it and no bar or dialog covers it. svelte-sonner does the hard parts (the
     stack that fans out on hover, swiping away, the timers that stop while you're on a toast or the tab is
     hidden); every look comes from our tokens in toast.css, since every toast is unstyled. */
  import { Toaster } from 'svelte-sonner';
  import { place } from './place.svelte';

  const EDGE = 16;
  const offset = $derived(place.top ? { top: EDGE } : { bottom: EDGE + place.lift });
  const mobileOffset = $derived(place.top ? { top: 10, left: 10, right: 10 } : { bottom: 10 + place.lift, left: 10, right: 10 });
</script>

{#snippet good()}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{/snippet}
{#snippet bad()}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7.5v5.5M12 16.6v.1" /><circle cx="12" cy="12" r="9" /></svg>{/snippet}
{#snippet info()}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 11v5.5M12 7.4v.1" /><circle cx="12" cy="12" r="9" /></svg>{/snippet}
{#snippet undo()}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>{/snippet}

<Toaster
  position={place.top ? 'top-center' : 'bottom-center'}
  swipeDirections={[place.top ? 'top' : 'bottom', 'left', 'right']}
  {offset}
  {mobileOffset}
  gap={10}
  visibleToasts={3}
  pauseWhenPageIsHidden
  containerAriaLabel="Notifications"
  successIcon={good}
  errorIcon={bad}
  infoIcon={info}
  warningIcon={undo}
  toastOptions={{
    unstyled: true,
    classes: {
      toast: 'ui-toast',
      icon: 'ui-toast-icon',
      content: 'ui-toast-content',
      title: 'ui-toast-title',
      description: 'ui-toast-desc',
      actionButton: 'ui-toast-action',
      cancelButton: 'ui-toast-cancel',
    },
  }}
/>
