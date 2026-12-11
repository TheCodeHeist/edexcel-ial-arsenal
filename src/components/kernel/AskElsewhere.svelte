<script lang="ts">
  /* The small button next to an "Ask Kernel" button in a Svelte component: one click asks the student's default
     app (Claude, ChatGPT or Gemini, picked in Kernel's settings) the same thing, in a new tab, on their own account;
     the arrow beside it picks another app. The past-paper pages use plain-HTML copies of this markup instead
     (AskElsewhere.astro), run by listenForElsewhere() in handoff.ts, so keep the two in step. */
  import { onMount } from 'svelte';
  import { HANDOFF_APPS, handoffApp, getAskApp, iconBox, openIn, openedNote, placeBelow, type HandoffApp, type HandoffId } from '../../lib/kernel/handoff';

  let { prompt, sm = false }: {
    /** what to ask; may be async (the tab opens at once and waits) */
    prompt: () => string | Promise<string>;
    sm?: boolean;
  } = $props();

  let open = $state(false);
  let note = $state('');
  let current = $state<HandoffId>('claude');
  let root = $state<HTMLElement>();
  let more = $state<HTMLButtonElement>();
  let timer = 0;
  const app = $derived(handoffApp(current));

  onMount(() => {
    current = getAskApp();
    const sync = () => (current = getAskApp());
    const follow = () => { if ((open || note) && root) placeBelow(root); }; // they float on the screen: follow the buttons
    addEventListener('storage', sync);
    addEventListener('arsenal-ask-app', sync);
    addEventListener('scroll', follow, true);
    addEventListener('resize', follow);
    return () => {
      removeEventListener('storage', sync); removeEventListener('arsenal-ask-app', sync);
      removeEventListener('scroll', follow, true); removeEventListener('resize', follow);
      clearTimeout(timer);
    };
  });

  function ask(a: HandoffApp) {
    open = false;
    openIn(a, prompt()).then((ok) => {
      note = openedNote(a, ok);
      clearTimeout(timer);
      timer = window.setTimeout(() => (note = ''), 6000);
    });
  }
  function toggle() {
    open = !open;
    if (open) queueMicrotask(() => root?.querySelector<HTMLElement>('.kx-else-menu button')?.focus());
  }
  // after the DOM has the new state: float the menu or note above the page, under the buttons
  $effect(() => { void open; void note; if (root) placeBelow(root); });
  function onWindowClick(e: MouseEvent) { if (open && !root?.contains(e.target as Node)) open = false; }
  function onKey(e: KeyboardEvent) { if (open && e.key === 'Escape') { open = false; more?.focus(); } }
</script>

<svelte:window onclick={onWindowClick} onkeydown={onKey} />

<span class="kx-else" class:sm class:open bind:this={root}>
  <button type="button" class="btn kx-else-go" class:sm title={`Ask ${app.name} instead (opens in a new tab)`} aria-label={`Ask ${app.name}`} onclick={() => ask(app)}>
    <svg viewBox={iconBox(app)} aria-hidden="true"><path d={app.icon} /></svg>
  </button>
  <button type="button" class="btn kx-else-more" class:sm bind:this={more} aria-haspopup="menu" aria-expanded={open} aria-label="Ask a different AI app" title="Ask a different AI app" onclick={toggle}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
  </button>
  <span class="kx-else-menu" role="menu" popover="manual">
    {#each HANDOFF_APPS as a (a.id)}
      <button type="button" role="menuitem" onclick={() => ask(a)}>
        <svg viewBox={iconBox(a)} aria-hidden="true"><path d={a.icon} /></svg>Ask {a.name}
      </button>
    {/each}
    <small>Opens in a new tab, on your own account there.</small>
  </span>
  <span class="kx-else-note" role="status" popover="manual">{note}</span>
</span>
