<script lang="ts">
  /* The What's New window (src/lib/whatsNew opens it; the words are in src/data/whats-new.md).
     Each kind of screen gets its own form, and only the changes that reach it:
     - a computer: a wide window, the versions down the left and the chosen one on the right;
     - a tablet: a narrower window with the newest version open and the older ones folded under it;
     - a phone: the same list in a sheet, which swipes down to close.
     The version number stands on a strip of drafting paper, in the look of the New Year drawing. */
  import { onMount } from 'svelte';
  import * as Dialog from '../ui/dialog';
  import { Badge } from '../ui/badge';
  import { Collapsible } from '../ui/collapsible';
  import { getSurface } from '../../lib/surface';
  import text from '../../data/whats-new.md?raw';
  import { forDevice, parseWhatsNew, type Kind, type Release } from '../../lib/whatsNew/parse';

  let { open = $bindable(true), onShown, onClosed }: {
    open?: boolean;
    /** called once with the newest version, when the student has been shown it */
    onShown?: (version: string) => void;
    onClosed?: () => void;
  } = $props();

  const all = parseWhatsNew(text);
  const surface = getSurface().surface;
  const wide = surface === 'desktop';
  const releases = forDevice(all, surface);
  let chosen = $state.raw(releases[0]);   // raw, so it stays the same object as the one in the list
  let panel = $state<HTMLElement>();

  const TONE: Record<Kind, 'accent' | 'good' | 'neutral'> = { New: 'accent', Better: 'good', Fixed: 'neutral' };
  const day = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  function choose(r: Release) { chosen = r; if (panel) panel.scrollTop = 0; }

  onMount(() => onShown?.(all[0].version));
</script>

{#snippet changes(r: Release)}
  <ul class="wn-list">
    {#each r.changes as c}
      <li>
        <span class="wn-kind"><Badge tone={TONE[c.kind]}>{c.kind}</Badge></span>
        <p>{#each c.bits as b}{#if b.href}<a href={b.href} onclick={() => { open = false; }}>{b.text}</a>{:else if b.bold}<b>{b.text}</b>{:else}{b.text}{/if}{/each}</p>
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet hero(r: Release)}
  <div class="wn-hero">
    <p class="wn-num"><span class="sr-only">Version </span>{r.version}</p>
    <div class="wn-about">
      <h3>{r.title}</h3>
      <p class="wn-date">{day(r.date)}</p>
    </div>
  </div>
{/snippet}

<Dialog.Root bind:open>
  <Dialog.Content size={wide ? 'lg' : 'md'} {onClosed}>
    <Dialog.Header title="What’s new" closeLabel="Close what’s new" />
    {#if wide}
      <div class="wn-cols">
        <nav class="wn-rail" aria-label="Versions">
          {#each releases as r}
            <button type="button" aria-current={r === chosen ? 'true' : undefined} onclick={() => choose(r)}>
              <b>{r.version}</b><span>{day(r.date)}</span>
            </button>
          {/each}
        </nav>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex (it scrolls, so a keyboard has to be able to reach it) -->
        <div class="wn-panel" bind:this={panel} tabindex="0" role="region" aria-label={`Version ${chosen.version}`}>
          {@render hero(chosen)}
          {@render changes(chosen)}
        </div>
      </div>
    {:else}
      <Dialog.Body class="wn-body">
        {@render hero(releases[0])}
        {@render changes(releases[0])}
        {#if releases.length > 1}
          <div class="wn-older">
            <h3>Earlier versions</h3>
            {#each releases.slice(1) as r}
              <Collapsible variant="box">
                {#snippet trigger()}<span class="wn-old"><b>{r.version}</b> {r.title} <small>{day(r.date)}</small></span>{/snippet}
                {@render changes(r)}
              </Collapsible>
            {/each}
          </div>
        {/if}
      </Dialog.Body>
    {/if}
  </Dialog.Content>
</Dialog.Root>

<style>
  /* one height for every version, so the window doesn't jump when another is chosen */
  .wn-cols{display:grid;grid-template-columns:190px minmax(0,1fr);height:min(510px,70dvh);min-height:0}
  .wn-rail{display:flex;flex-direction:column;gap:2px;padding:12px 10px;border-right:1px solid var(--line);overflow-y:auto}
  .wn-rail button{display:flex;flex-direction:column;gap:2px;padding:9px 12px;border:0;border-radius:var(--r-md);background:none;color:var(--muted);
    font:inherit;font-size:12.5px;text-align:left;cursor:pointer}
  .wn-rail b{font:600 15px/1.2 var(--f-mono);color:var(--ink)}
  .wn-rail button:hover{background:color-mix(in srgb,var(--ink) 5%,transparent)}
  .wn-rail button[aria-current]{background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--ink)}
  .wn-rail button[aria-current] b{color:color-mix(in srgb,var(--accent) 80%,var(--ink))}
  .wn-rail button:focus-visible,.wn-panel:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
  .wn-panel{overflow-y:auto;overscroll-behavior:contain}
  :global(.ui-dialog-body.wn-body){padding:0 0 20px}

  /* drafting paper: a fine grid, a stronger line every fifth, and a centre line under the number */
  .wn-hero{display:flex;align-items:center;gap:18px;padding:20px 22px;border-bottom:1px solid var(--line);background:
    linear-gradient(color-mix(in srgb,var(--line) 60%,transparent) 1px,transparent 1px) -1px -1px/80px 80px,
    linear-gradient(90deg,color-mix(in srgb,var(--line) 60%,transparent) 1px,transparent 1px) -1px -1px/80px 80px,
    linear-gradient(color-mix(in srgb,var(--line) 28%,transparent) 1px,transparent 1px) -1px -1px/16px 16px,
    linear-gradient(90deg,color-mix(in srgb,var(--line) 28%,transparent) 1px,transparent 1px) -1px -1px/16px 16px,
    var(--bg)}
  .wn-num{position:relative;margin:0;padding:0 14px;font:700 58px/1 var(--f-display);letter-spacing:-.02em;color:var(--accent)}
  /* measured like a drawing: a line between two ticks, as wide as the number */
  .wn-num::after{content:"";position:absolute;left:8px;right:8px;bottom:-9px;height:9px;border:solid var(--muted);border-width:0 1px;
    background:linear-gradient(var(--muted),var(--muted)) center/100% 1px no-repeat}
  .wn-about{min-width:0}
  .wn-about h3{margin:0;font:700 19px/1.25 var(--f-display);color:var(--ink)}
  .wn-date{margin:5px 0 0;font:500 12px/1.3 var(--f-mono);color:var(--muted)}

  .wn-list{list-style:none;margin:0;padding:8px 22px 16px}
  .wn-list li{display:grid;grid-template-columns:62px minmax(0,1fr);gap:12px;align-items:baseline;padding:10px 0}
  .wn-list li + li{border-top:1px solid color-mix(in srgb,var(--line) 60%,transparent)}
  .wn-list p{margin:0;font-size:14.5px;line-height:1.5;color:var(--ink)}
  .wn-list a{color:var(--accent);font-weight:500}
  .wn-older{padding:6px 22px 0}
  .wn-older h3{margin:0 0 8px;font:600 11px/1 var(--f-mono);letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
  .wn-older .wn-list{padding:0 14px 6px}
  .wn-old{min-width:0}
  .wn-old b{font-family:var(--f-mono)}
  .wn-old small{display:block;margin-top:2px;font-weight:400;color:var(--muted)}
  @media (max-width:480px){
    .wn-hero{gap:12px;padding:18px 16px 22px}
    .wn-num{padding:0 8px;font-size:46px}
    .wn-num::after{left:4px;right:4px}
    .wn-about h3{font-size:17px}
    .wn-list{padding:6px 16px 14px}
    .wn-list li{grid-template-columns:minmax(0,1fr);gap:6px}
    .wn-older{padding:4px 16px 0}
  }
</style>
