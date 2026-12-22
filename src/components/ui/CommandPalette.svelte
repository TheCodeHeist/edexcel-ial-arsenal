<script lang="ts">
  /* The control centre (Ctrl+K, ⌘K, or the search button): one box that finds anything on the site, changes settings,
     runs commands ("mock p1 45 min", "timer 25"), answers sums, and hands the rest to Kernel. This file only draws it
     and works the keys; everything it can do is in lib/control/, loaded once the page has settled.
     It is a Dialog (ui/dialog): on a wide screen a window near the top with the box focused; on a phone the usual
     sheet, half-way up, that rises when the box is tapped. The box and its rows are a Command (ui/command), which works
     ↑ ↓ and Enter; the keys added here are → for a row's other actions and ← to come back. */
  import { onMount } from 'svelte';
  import * as Dialog from './dialog';
  import * as Command from './command';
  import type { CmdAction, CmdItem } from '../../lib/searchIndex';
  import type { Session } from '../../lib/control';
  import { Badge, type BadgeTone } from './badge';
  import { SwitchTrack } from './switch';
  import { Kbd } from './kbd';

  /* Each result's kind as a badge: chemistry in its own colour, physics, AI and answers in the accent, actions in green. */
  function tagLook(tag: string): { tone: BadgeTone; style?: string } {
    const t = tag.toLowerCase();
    if (t === 'chem') return { tone: 'hue', style: '--hue: var(--ligand)' };
    if (['phys', 'ai', 'answer'].includes(t)) return { tone: 'accent' };
    if (['action', 'this page'].includes(t)) return { tone: 'good' };
    return { tone: 'neutral' };
  }

  type Control = typeof import('../../lib/control');
  let ctl = $state.raw<Control | null>(null);
  let session = $state.raw<Session | null>(null);
  let open = $state(false);
  let q = $state('');
  let sel = $state(0);
  let inputEl = $state<HTMLInputElement>();
  let listEl = $state<HTMLElement>();
  let list = $state.raw<CmdItem[]>([]);
  let loading = $state(false);
  let failed = $state('');
  let msg = $state('');            // what the last thing did: "Copied", or why it couldn't
  let bad = $state(false);
  let busy = $state(false);
  let sure = $state('');           // the entry waiting for a second press
  let more = $state.raw<CmdItem | null>(null);   // whose other actions are showing
  let turn = $state(0);            // goes up when a setting changes, so the switches are read again

  const acts = $derived.by(() => { void turn; return more && ctl ? ctl.actionsFor(more, q) : []; });

  let getting: Promise<Control> | null = null;
  const load = () => (getting ??= import('../../lib/control').then((m) => (ctl = m)).catch((e) => { getting = null; throw e; }));

  /** Works the list out again for what's typed. `stay`: keep the same row chosen. */
  function refresh(stay = false) {
    if (!ctl || !session) return;
    const was = list[sel]?.id;
    list = ctl.respond(q, session);
    const at = stay ? list.findIndex((x) => x.id === was) : -1;
    sel = at >= 0 ? at : q.trim() ? 0 : ctl.firstSafe(list);
  }
  function typed() { more = null; sure = ''; msg = ''; refresh(); listEl?.scrollTo(0, 0); }

  async function show() {
    if (document.documentElement.hasAttribute('data-layout-prompt')) return;
    open = true;
    q = ''; sel = 0; more = null; sure = ''; msg = ''; failed = ''; list = []; busy = false;
    loading = true;
    try {
      const c = await load();
      session = c.begin();
      refresh();
      // papers, topics and resources; the rest already works without them
      await c.loadIndex().catch(() => { failed = 'Papers and topics couldn’t load. Check your connection and open this again.'; });
      refresh(true);
    } catch { failed = 'This couldn’t load. Check your connection and try again.'; }
    finally { loading = false; }
  }
  function close() { open = false; }

  /** Runs something and says how it went. It stays open if `keep`, or if it failed. */
  async function perform(run: () => unknown, keep?: boolean) {
    msg = ''; bad = false;
    try {
      const r = run();
      if (r instanceof Promise) { busy = true; const said = await r; busy = false; if (keep && typeof said === 'string') msg = said; }
      else if (keep && typeof r === 'string') msg = r;
      if (!keep) { close(); return; }
      if (session && ctl) { turn++; session = ctl.begin(); refresh(true); }
    } catch (e) {
      busy = false; bad = true;
      msg = e instanceof Error && e.name === 'Error' ? e.message[0].toUpperCase() + e.message.slice(1) : 'That didn’t work. Try again.';
    }
  }

  function pick(it: CmdItem, newTab = false) {
    if (busy) return;
    if (it.fill) { q = it.fill; typed(); inputEl?.focus(); return; }
    if (it.danger && sure !== it.id) { sure = it.id; return; }
    sure = '';
    ctl?.used(it, q);
    if (it.href) { if (!newTab) close(); ctl?.go(it.href, newTab); }
    else if (it.run) void perform(() => it.run!(), it.keep);
  }
  function act(a: CmdAction) {
    if (busy) return;
    if (a.href) { close(); ctl?.go(a.href, a.newTab); }
    else if (a.run) void perform(a.run, a.keep);
  }
  function showMore(it: CmdItem) { more = it; sel = 0; sure = ''; msg = ''; inputEl?.focus(); }
  function back() { const it = more; more = null; sel = Math.max(0, list.findIndex((x) => x.id === it?.id)); }

  const atEnd = () => !!inputEl && inputEl.selectionStart === q.length && inputEl.selectionEnd === q.length;

  /* ↑ ↓ and Enter are the Command's; these are the control centre's own */
  function onInputKey(e: KeyboardEvent) {
    if (e.isComposing) return;
    if (e.key === 'ArrowRight' && !more && atEnd() && list[sel] && ctl?.actionsFor(list[sel], q).length) { e.preventDefault(); showMore(list[sel]); }
    else if (more && (e.key === 'ArrowLeft' || e.key === 'Backspace')) { e.preventDefault(); back(); }
  }
  /* Escape goes back one step: out of the other actions, then out of what's typed, then closes. Returns true while
     it still had something to undo, so the Dialog stays open. */
  function escape(): boolean {
    if (more) back(); else if (sure) sure = ''; else if (q) { q = ''; typed(); inputEl?.focus(); } else return false;
    return true;
  }

  onMount(() => {
    const onOpen = () => void show();
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) close(); else void show();
      }
    };
    window.addEventListener('arsenal-cmd', onOpen);
    document.addEventListener('keydown', onKey);
    // ready before it's asked for, but after everything the page itself needs
    const soon = setTimeout(() => void load().catch(() => {}), 3500);
    try { if (sessionStorage.getItem('arsenal-timer')) void import('../../lib/control/timer').then((t) => t.resumeTimer()); } catch { /* storage blocked */ }
    return () => {
      clearTimeout(soon);
      window.removeEventListener('arsenal-cmd', onOpen);
      document.removeEventListener('keydown', onKey);
    };
  });
</script>

<button
  class="perf-btn tool-icon cmd-trigger"
  type="button"
  aria-label="Search and control centre (Ctrl+K)"
  title="Search, or do anything (Ctrl+K / ⌘K)"
  onpointerenter={() => void load().catch(() => {})}
  onclick={show}
>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </svg>
</button>

<Dialog.Root bind:open>
  <Dialog.Content size="md" label="Search and control centre" class="cmd-modal" onEscape={escape}>
      <Command.Root bind:active={sel} onActiveChange={() => (sure = '')}>
        <Command.Input
          bind:ref={inputEl}
          data-autofocus
          inputmode="search"
          enterkeyhint="go"
          bind:value={q}
          oninput={typed}
          onkeydown={onInputKey}
          placeholder="Search, or type what you want to do…"
          label="Search, or type what you want to do"
        >
          {#snippet after()}
            {#if q}<button type="button" class="cmd-x" aria-label="Clear" onclick={() => { q = ''; typed(); inputEl?.focus(); }}>✕</button>{/if}
            <Kbd size="sm">Esc</Kbd>
          {/snippet}
        </Command.Input>

        {#if more}
          <div class="cmd-of">
            <button type="button" class="cmd-back" aria-label="Back to the list" onclick={() => { back(); inputEl?.focus(); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg></button>
            <span class="cmd-txt"><b>{more.title}</b></span>
          </div>
        {/if}

        <Command.List bind:ref={listEl} label={more ? `What else you can do with ${more.title}` : 'Results'}>
          {#if more}
            {#each acts as a, i (a.title)}
              <Command.Item index={i} onSelect={() => act(a)}>
                <span class="cmd-txt"><b>{a.title}</b>{#if a.sub}<small>{a.sub}</small>{/if}</span>
              </Command.Item>
            {/each}
          {:else}
            {#each list as it, i (it.id)}
              {#if it.group && it.group !== list[i - 1]?.group}<Command.Group heading={it.group} />{/if}
              {@const on = (void turn, it.on?.())}
              <div class="cmd-line" class:cmd-at={i === sel} role="presentation">
                <Command.Item index={i} class={[it.big && 'big', sure === it.id && 'danger'].filter(Boolean).join(' ')} onSelect={(e) => pick(it, e.ctrlKey || e.metaKey)}>
                  <span class="cmd-txt">
                    <b>{sure === it.id ? it.danger : it.title}</b>
                    <small>{it.sub}</small>
                  </span>
                  {#if it.on}<SwitchTrack on={!!on} /><span class="sr-only">{on ? 'on' : 'off'}</span>
                  {:else}<Badge {...tagLook(it.tag)}>{it.tag}</Badge>{/if}
                </Command.Item>
                {#if i === sel && !it.fill && ctl?.actionsFor(it, q).length}
                  <button type="button" class="cmd-more" tabindex="-1" aria-label={`More for ${it.title}`} title="More (→)" onclick={() => showMore(it)}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg></button>
                {/if}
              </div>
            {:else}
              <Command.Empty>{loading ? 'Getting ready…' : failed ? '' : `No matches for “${q}”.`}</Command.Empty>
            {/each}
          {/if}
          {#if failed}<Command.Empty>{failed}</Command.Empty>{/if}
        </Command.List>
      </Command.Root>

      <p class="cmd-msg" class:bad class:show={!!msg || busy} role="status">{busy ? 'One moment…' : msg}</p>
      <div class="cmd-foot">
        <span class="cmd-keys"><span><Kbd size="sm">↑</Kbd><Kbd size="sm">↓</Kbd>choose</span><span><Kbd size="sm">↵</Kbd>do it</span><span><Kbd size="sm">{more ? '←' : '→'}</Kbd>{more ? 'back' : 'more'}</span></span>
        <button type="button" onclick={() => { q = 'help'; typed(); inputEl?.focus(); }}>What can I type?</button>
      </div>
  </Dialog.Content>
</Dialog.Root>
