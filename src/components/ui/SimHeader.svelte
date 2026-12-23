<script lang="ts" generics="T extends string">
  /* The simulation top bar: title | tools | mode tabs (design book §2).
     On phone (data-surface="phone"), collapses into a native 48px app bar:
     [←] Title | [Mode ▾] (for 5+ mode labs, opens a 2-column native Mode Sheet) | [⋯] (opens a Quick Tools popover on New Design phones).
     On desktop & tablet, renders the standard header & mode strip untouched.
     Inside the redesign's shell (a lab moved to /next/, LabShell.astro) the page already has the bar with search, the
     booklet, settings and Ask, so on desktop and tablet this draws the redesign's page header (back pill to the
     subject, eyebrow, title) with the mode tabs under it, and none of its own tools. A phone keeps the app bar. */
  import { tick, onMount } from 'svelte';
  import ThemePicker from './ThemePicker.svelte';
  import PerfPicker from './PerfPicker.svelte';
  import CommandPalette from './CommandPalette.svelte';
  import DataBooklet from './DataBooklet.svelte';
  import { indicator } from '../../lib/motion';
  import * as Drawer from './drawer';
  import * as Popover from './popover';
  import { coverModesDock, resetModesDock, revealModesDock } from './drawer/modesDock';
  import { buttonClass } from './button';
  import { initLayout, getLayout, onLayout, mapHrefToLayout, type LayoutChoice } from '../../lib/layoutChoice';
  import { getSurface, onSurface } from '../../lib/surface';
  import { kernel } from '../../lib/kernel/store.svelte';
  import AskElsewhere from '../kernel/AskElsewhere.svelte';
  import { askPrompt } from '../../lib/kernel/handoff';
  import PageHeader from '../blocks/page-header/PageHeader.svelte';
  import { SUBJECTS } from '../../data/subjects';

  type Overlay = 'modes' | 'tools';
  type Tool = 'cmd' | 'booklet' | 'ai' | 'settings';

  let { title, accent = 1, eyebrow, back, tabs, value, onselect, onPhoneOverlayChange, phoneHeaderFidelity = false }: {
    title: string; accent?: number; eyebrow: string; back: { href: string; label: string };
    tabs: readonly (readonly [T, string, string?])[]; value: T; onselect: (v: T) => void;
    onPhoneOverlayChange?: (open: boolean, kind: Overlay) => void;
    /** Roll the reviewed compact phone header/popup into one lab at a time. */
    phoneHeaderFidelity?: boolean;
  } = $props();

  let tabEl = $state<HTMLElement>();
  let modeSheet = $state(false);
  let toolsSheet = $state(false);
  let quickOpen = $state(false);
  let kernelReturn = $state<HTMLElement | null>(null);
  let phone = $state(typeof window !== 'undefined' && getSurface().surface === 'phone');
  let activeOverlay: Overlay | null = null;
  const modesOwner = {};
  let queuedTool: Tool | null = null;
  let queuedQuickTool: Tool | null = null;
  let ly = $state<LayoutChoice>('classic');
  const betaPhone = $derived(ly === 'next' && phone);
  const originalHeader = $derived(betaPhone && phoneHeaderFidelity);
  const backHref = $derived(mapHrefToLayout(back.href, ly));
  // The labs are client-only apps, so the shell is already in the document when this runs: no flash of the other header.
  const inShell = typeof document !== 'undefined' && document.documentElement.dataset.ui === 'flat';
  // In the shell the back pill names the subject page it goes to, as on every redesign page.
  const backLabel = $derived(inShell ? (SUBJECTS.find((s) => back.href.replace(/\//g, '') === s.id)?.name ?? back.label) : back.label);
  const shellHead = $derived(inShell && !phone);

  onMount(() => {
    initLayout();
    ly = getLayout();
    phone = getSurface().surface === 'phone';
    const offLayout = onLayout((s) => (ly = s));
    const offSurface = onSurface((s) => (phone = s.surface === 'phone'));
    return () => {
      offLayout(); offSurface();
      resetModesDock(modesOwner);
      if (activeOverlay) onPhoneOverlayChange?.(false, activeOverlay);
    };
  });

  const manyTabs = $derived(tabs.length >= 5);
  const activeTab = $derived(tabs.find(([v]) => v === value) ?? tabs[0]);
  const activeLabel = $derived(activeTab ? (activeTab[2] ?? activeTab[1]) : '');

  function pickMode(v: T) {
    modeSheet = false;
    onselect(v);
  }

  function toggleOverlay(kind: Overlay, trigger?: HTMLButtonElement) {
    const opening = !(kind === 'modes' ? modeSheet : toolsSheet);
    if (betaPhone && opening) {
      if (activeOverlay) return;
      activeOverlay = kind;
      if (kind === 'modes') {
        // Preserve the native dialog's return target even when a phone does not focus the tapped button.
        trigger?.focus({ preventScroll: true });
        coverModesDock(modesOwner);
      }
      onPhoneOverlayChange?.(true, kind);
    }
    modeSheet = kind === 'modes' && opening;
    toolsSheet = kind === 'tools' && opening;
  }

  $effect(() => {
    if (!betaPhone) resetModesDock(modesOwner);
    else if (!modeSheet && activeOverlay === 'modes') revealModesDock(modesOwner);
  });

  function overlayClosed(kind: Overlay) {
    if (activeOverlay !== kind) return;
    activeOverlay = null;
    onPhoneOverlayChange?.(false, kind);
    if (kind === 'tools' && queuedTool) {
      const tool = queuedTool;
      queuedTool = null;
      launchTool(tool);
    }
  }

  function runTool(which: Tool) {
    if (quickOpen) {
      if (originalHeader) {
        // The shared original exit remains visible and inert until its last frame.
        // Launch the next experience only after the top layer is released.
        queuedQuickTool = which;
        quickOpen = false;
        return;
      }
      quickOpen = false;
      // Let the popover release its top layer and restore focus before handing off.
      void tick().then(() => launchTool(which, true));
      return;
    }
    if (activeOverlay === 'tools') {
      queuedTool ??= which;
      toolsSheet = false;
      return;
    }
    toolsSheet = false;
    launchTool(which);
  }

  function quickClosed() {
    if (!queuedQuickTool) return;
    const which = queuedQuickTool;
    queuedQuickTool = null;
    launchTool(which, true);
  }

  function launchTool(which: Tool, fromQuick = false) {
    if (which === 'ai') {
      if (fromQuick && !kernel.open && document.activeElement instanceof HTMLElement) {
        kernelReturn = document.activeElement;
        void tick().then(() => document.querySelector<HTMLElement>('#kernel-panel .kx-head button[aria-label="Close Kernel"]')?.focus({ preventScroll: true }));
      }
      kernel.open = true;
    } else if (which === 'cmd') {
      window.dispatchEvent(new CustomEvent('arsenal-cmd'));
    } else if (which === 'booklet') {
      window.dispatchEvent(new CustomEvent('arsenal-booklet', fromQuick ? { detail: 'open' } : undefined));
    } else {
      // Defer 1 tick so click-outside listener on PerfPicker doesn't immediately close it
      setTimeout(() => window.dispatchEvent(new CustomEvent('arsenal-settings')), 0);
    }
  }

  $effect(() => {
    if (!kernelReturn || kernel.open) return;
    const opener = kernelReturn;
    kernelReturn = null;
    void tick().then(() => {
      const focused = document.activeElement;
      if (!kernel.open && opener.isConnected && (focused === document.body || document.querySelector('#kernel-panel')?.contains(focused))) {
        opener.focus({ preventScroll: true });
      }
    });
  });

  $effect(() => {
    void value;
    tick().then(() => {
      const cur = tabEl?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (cur && tabEl && tabEl.scrollWidth > tabEl.clientWidth + 2) {
        cur.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
      }
    });
  });
</script>

{#snippet modeTabs()}
  <div class="tabs" bind:this={tabEl} data-count={tabs.length} role="tablist" aria-label="Mode" use:indicator>
    {#each tabs as [v, long, short] (v)}
      <button role="tab" type="button" aria-selected={value === v} aria-label={long} onclick={() => onselect(v)}>
        {#if short}<span class="lg">{long}</span><span class="sm">{short}</span>{:else}{long}{/if}
      </button>
    {/each}
  </div>
{/snippet}

{#if shellHead}
  <PageHeader id="lab-h" class="lab-head" {title} {eyebrow} back={{ href: backHref, label: backLabel }} after={modeTabs} />
{:else}
<header class="top" class:many-tabs={manyTabs} class:original-phone-header={originalHeader}>
  <div class="brand">
    <div class="sim-back-row">
      <a class="home-link" href={backHref} aria-label={`Back to ${backLabel}`}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
        <span>{backLabel}</span>
      </a>
      <p class="eyebrow">{eyebrow}</p>
    </div>
    <h1><span class="d">{title.slice(0, accent)}</span>{title.slice(accent)}</h1>
  </div>

  <div class="top-tools">
    {#if manyTabs}
      <button
        type="button"
        class="app-mode-pill"
        aria-haspopup="dialog"
        aria-expanded={modeSheet}
        onclick={(event) => toggleOverlay('modes', event.currentTarget)}
      >
        <span>{activeLabel}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
    {/if}
    {#if betaPhone}
      <Popover.Root bind:open={quickOpen} onOpenChange={(open) => { if (open) queuedQuickTool = null; }}>
        <Popover.Trigger class="perf-btn app-more-btn" aria-label="Tools and settings">
          {@render moreIcon()}
        </Popover.Trigger>
        <Popover.Content label="Tools and settings" align="end" sheet={false} class="app-quick-tools"
          presentation={originalHeader ? 'lab-quick' : undefined} onClosed={quickClosed}>
          <h2>Tools &amp; Settings</h2>
          <div class="app-action-list">
            {@render toolActions()}
          </div>
        </Popover.Content>
      </Popover.Root>
    {:else}
    <button
      type="button"
      class="perf-btn app-more-btn"
      aria-label="Tools and settings"
      aria-haspopup="dialog"
      aria-expanded={toolsSheet}
      onclick={() => toggleOverlay('tools')}
    >
      {@render moreIcon()}
    </button>
    {/if}
    <!-- in the shell these are the bar's; a second copy would answer Ctrl+K twice -->
    {#if !inShell}
      <div class="desktop-tools">
        <CommandPalette />
        <DataBooklet />
        <ThemePicker />
        <PerfPicker />
      </div>
    {/if}
  </div>

  {@render modeTabs()}

  <Drawer.Root bind:open={modeSheet}>
    <Drawer.Content label={`Switch ${title} mode`} class={betaPhone ? 'app-mode-sheet' : ''} fitInitialSnap={betaPhone} sheetPreset={betaPhone ? 'calm-dim' : undefined}
      syncSheetScrim={betaPhone} onClosed={() => overlayClosed('modes')}>
      <Drawer.Header title={`${title} · Modes`} close={!betaPhone}>
        {#snippet actions()}
          {#if betaPhone}
            <Drawer.Close class={buttonClass({ class: 'app-mode-done' })}>Done</Drawer.Close>
          {/if}
        {/snippet}
      </Drawer.Header>
      <Drawer.Body class="app-mode-grid">
        {#each tabs as [v, long] (v)}
          <button type="button" class="app-mode-item" aria-pressed={value === v} onclick={() => pickMode(v)}>
            <span>{long}</span>
            {#if value === v}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 13l4 4L19 7" />
              </svg>
            {/if}
          </button>
        {/each}
      </Drawer.Body>
    </Drawer.Content>
  </Drawer.Root>

  {#if !betaPhone}
  <Drawer.Root bind:open={toolsSheet}>
    <Drawer.Content label="Tools and settings" onClosed={() => overlayClosed('tools')}>
      <Drawer.Header title="Tools & Settings" />
      <Drawer.Body class="app-action-list">
        {@render toolActions()}
      </Drawer.Body>
    </Drawer.Content>
  </Drawer.Root>
  {/if}
</header>
{/if}

{#snippet moreIcon()}
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" />
  </svg>
{/snippet}

{#snippet toolActions()}
  <div class="app-action-pair">
    <button type="button" class="app-action-row" data-autofocus={originalHeader ? '' : undefined} onclick={() => runTool('ai')}>
      <span class="app-action-i accent"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" /></svg></span>
      <span class="app-action-txt"><b>Ask Kernel AI</b><small>Get step-by-step help on this lab</small></span>
    </button>
    <AskElsewhere prompt={() => askPrompt({ ask: 'Help me understand what this lab shows and the Edexcel IAL topic behind it, step by step. I will tell you what I am stuck on.', page: { name: title } })} />
  </div>
  <button type="button" class="app-action-row" onclick={() => runTool('booklet')}>
    <span class="app-action-i"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" /></svg></span>
    <span class="app-action-txt"><b>Formula &amp; Data Booklet</b><small>Constants, equations, periodic &amp; stat tables</small></span>
  </button>
  <button type="button" class="app-action-row" onclick={() => runTool('cmd')}>
    <span class="app-action-i"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg></span>
    <span class="app-action-txt"><b>Quick Search</b><small>Jump to any lab, topic, or past paper</small></span>
  </button>
  <button type="button" class="app-action-row" onclick={() => runTool('settings')}>
    <span class="app-action-i"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" /></svg></span>
    <span class="app-action-txt"><b>Settings &amp; Themes</b><small>Palette, appearance, performance &amp; layout</small></span>
  </button>
{/snippet}
