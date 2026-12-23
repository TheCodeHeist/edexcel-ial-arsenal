<script lang="ts">
  /* Build: parts bin | the board with its tools | the inspector. Keyboard: Delete removes the selection, R rotates,
     Ctrl+Z / Ctrl+Shift+Z (or Ctrl+Y) undo and redo, Escape clears the selection. */
  import { watchSurface } from '../../lib/surface';
  import { drawerSnapMemory } from '../../lib/drawerSnapMemory';
  import * as Drawer from '../../components/ui/drawer';
  import Board, { type Flow } from './Board.svelte';
  import Tray from './Tray.svelte';
  import Inspector from './Inspector.svelte';
  import Seg from '../../components/ui/Seg.svelte';
  import { Icon } from '../../components/ui/icon';
  import type { Editor } from './editor.svelte';
  import type { Solution } from './solve';
  import type { Example } from './examples';
  import type { Kind } from './parts';
  import type { Clock } from './transient.svelte';
  import { num } from './format';
  import Scope from './Scope.svelte';

  let { ed, sol, prefs, clock = null, holding = $bindable(false), error = '', hidden: off = false, persistentPanels = false, example = $bindable('') }: {
    ed: Editor; sol: Solution; prefs: { flow: Flow; values: boolean; zoom: number; zoomMobile: number; adv: boolean; scope: boolean; scopePins: string[]; scopeLayout: 'overlay' | 'stack' };
    clock?: Clock | null; holding?: boolean; error?: string; hidden?: boolean; persistentPanels?: boolean; example?: string;
  } = $props();
  const SPEEDS = [['0.1', '×0.1'], ['1', '×1'], ['10', '×10']] as const;

  const ZOOMS = [1, 1.5, 2, 2.5];

  /* phones get their own zoom (the whole board would be too small to edit); the board then scrolls inside its frame */
  let narrow = $state(false);
  $effect(() => watchSurface((s) => (narrow = s.surface === 'phone')));
  const zoom = $derived(narrow ? (prefs.zoomMobile ?? 1) : prefs.zoom);
  const setZoom = (z: number) => { if (narrow) prefs.zoomMobile = z; else prefs.zoom = z; };
  const step = (d: number) => { const i = ZOOMS.findIndex((z) => z >= zoom - 1e-9); setZoom(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, (i < 0 ? 0 : i) + d))]); };

  let board = $state<ReturnType<typeof Board>>();
  let workspace: HTMLElement;
  const panes = [{ id: 'parts', label: 'Parts', icon: partsIcon }, { id: 'inspector', label: 'Inspector', icon: inspectorIcon }] as const;
  type Pane = (typeof panes)[number]['id'];
  const memory = drawerSnapMemory<Pane>('circuit-build', () => 'compact');
  let drawer = $state<ReturnType<typeof Drawer.PersistentGroup<Pane>>>();
  let pane = $state<Pane>('parts'), panelsOpen = $state(false), snap = $state(0);
  $effect(() => { if (!persistentPanels) panelsOpen = false; });

  function addFromTray(k: Kind) {
    ed.add(k); example = '';
    if (persistentPanels) drawer?.close();
  }

  function exampleFromTray(ex: Example) {
    loadExample(ex);
    if (persistentPanels) drawer?.close();
  }
  const shortNames = $derived(sol.shorts.map((id) => ed.c.parts.find((p) => p.id === id)?.name).filter(Boolean));
  const selPart = $derived(ed.sel?.t === 'part' ? ed.c.parts.find((p) => p.id === ed.sel?.id) ?? null : null);

  function drop(k: Kind, x: number, y: number) {
    // A zoomed SVG may extend outside its clipped board; don't accept a drop
    // through another layer, on the toolbar or on the hidden part of the canvas.
    if (persistentPanels) {
      const hit = document.elementFromPoint(x, y)?.closest('.board-box .board');
      if (!hit || !workspace?.contains(hit)) return false;
    }
    const at = board?.gridAt(x, y);
    if (!at) return false;
    ed.add(k, at); example = '';
    return true;
  }
  // pins saved before channels had a quantity were bare meter ids: give them the meter's own quantity
  $effect(() => {
    if (!prefs.scopePins.some((k) => !k.includes(':'))) return;
    prefs.scopePins = prefs.scopePins.map((k) => k.includes(':') ? k : k + (ed.c.parts.find((p) => p.id === k)?.kind === 'ammeter' ? ':i' : ':v'));
  });

  function loadExample(ex: Example) {
    const d = ex.data();
    ed.load(d); example = ex.id;
    // an example that is about signals opens the oscilloscope with its probes pinned
    if (ex.pins) { prefs.scope = true; prefs.scopePins = d.parts.filter((p) => ex.pins!.includes(p.name)).map((p) => p.id + (p.kind === 'ammeter' ? ':i' : ':v')); }
  }

  function key(e: KeyboardEvent) {
    if (off) return;
    const t = e.target as HTMLElement;
    if (t.closest('input,select,textarea,[contenteditable]')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) ed.redo(); else ed.undo(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); ed.redo(); }
    else if (mod || e.altKey) return;
    else if ((e.key === 'Delete' || e.key === 'Backspace') && ed.sel) { e.preventDefault(); ed.remove(); }
    else if (e.key.toLowerCase() === 'r' && ed.sel?.t === 'part') { e.preventDefault(); ed.rotate(); }
    else if (e.key === 'Escape' && !panelsOpen) ed.select(null);
    else if (e.key === ' ' && clock && !(panelsOpen && t.closest('button'))) { e.preventDefault(); clock.playing = !clock.playing; }
  }
</script>

{#snippet partsIcon()}<Icon name="parts-grid" width="18" height="18" stroke-width="1.8" focusable="false" />{/snippet}
{#snippet inspectorIcon()}<Icon name="inspect" width="18" height="18" stroke-width="1.8" focusable="false" />{/snippet}

<!-- pressing anywhere on the board or inspector holds the clock until the press ends -->
<svelte:window onkeydown={key} onpointerup={() => (holding = false)} onpointercancel={() => (holding = false)} onblur={() => (holding = false)} />

{#snippet trayContents(inDrawer: boolean)}
  <div class="ph"><h2>Parts</h2></div>
  <div class="tray-scope">
    <Seg label="Syllabus" options={[['core', 'Units 2 & 3'], ['adv', '+ Unit 4: capacitors', '+ Capacitors']]} value={prefs.adv ? 'adv' : 'core'} onchange={(v) => (prefs.adv = v === 'adv')} />
  </div>
  <Tray adv={prefs.adv} onadd={addFromTray} ondrop={drop} onexample={exampleFromTray} current={example}
    onhold={inDrawer ? () => drawer?.suspendForItemDrag() : undefined}
    onfinish={inDrawer ? (placed) => drawer?.finishItemDrag(placed) : undefined} />
{/snippet}

<main class="layout build" class:timed={!!clock} hidden={off} bind:this={workspace}
  data-circuit-persistent={persistentPanels ? '' : undefined}>
  {#if !persistentPanels}
    <section class="panel tray" aria-label="Parts bin">{@render trayContents(false)}</section>
  {/if}

  <section class="panel stage" aria-label="Circuit board">
    <div class="stage-head">
      <div class="label-chip"><small>Board</small><span>{ed.c.parts.length} {ed.c.parts.length === 1 ? 'part' : 'parts'}</span></div>
      <div class="stage-tools">
        {#if clock}
          <button class="btn primary playbtn" type="button" onclick={() => (clock.playing = !clock.playing)} title="Play or pause time (Space)">
            {#if clock.playing}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="3" stroke-linecap="round" /></svg>Pause
            {:else}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="currentColor" /></svg>Play{/if}
          </button>
        {/if}
        <button class="btn circuit-history" type="button" disabled={!ed.canUndo} onclick={() => ed.undo()} title="Undo (Ctrl+Z)" aria-label="Undo"><span>Undo</span><Icon name="undo" width="20" height="20" stroke-width="1.8" /></button>
        <button class="btn circuit-history" type="button" disabled={!ed.canRedo} onclick={() => ed.redo()} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><span>Redo</span><Icon name="redo" width="20" height="20" stroke-width="1.8" /></button>
        <button class="btn" type="button" disabled={!ed.c.parts.length && !ed.c.wires.length} onclick={() => { ed.clear(); example = ''; }}>Clear</button>
      </div>
    </div>
    <div class="board-box" onpointerdowncapture={() => { if (clock) holding = true; }} role="presentation">
      <Board bind:this={board} c={ed.c} {sol} {ed} flow={prefs.flow} values={prefs.values} {zoom} onzoom={setZoom} label="Circuit board: {ed.c.parts.map((p) => p.name).join(', ') || 'empty'}" />
      {#if shortNames.length}
        <div class="bwarn" role="alert">Short circuit across {shortNames.join(', ')}</div>
      {:else if !ed.c.parts.length}
        <div class="bempty">Add parts from the bin, or load an example.</div>
      {/if}
      {#if ed.sel}
        <div class="board-selbar" role="toolbar" aria-label="Selected item actions">
          <span class="sel-lbl">{selPart ? selPart.name : 'Wire'}</span>
          <div class="sel-acts">
            {#if ed.sel.t === 'part'}
              <button class="btn" type="button" onclick={() => ed.rotate()} title="Rotate 90° (R)">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" />
                </svg>
                Rotate
              </button>
            {/if}
            <button class="btn danger" type="button" onclick={() => ed.remove()} title="Delete (Del)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" />
              </svg>
              Delete
            </button>
          </div>
        </div>
      {/if}
    </div>
    {#if clock}
      <div class="timebar" role="group" aria-label="Time">
        <Seg label="Speed" options={SPEEDS} value={String(clock.speed) as '0.1' | '1' | '10'} onchange={(v) => (clock.speed = Number(v))} />
        <span class="clock">t = {clock.t < 100 ? clock.t.toFixed(1) : num(clock.t)} s{#if !clock.playing}<em>paused</em>{:else if holding}<em>held while you edit</em>{/if}</span>
        <button class="btn" type="button" onclick={() => clock.reset()} title="Discharge every capacitor and set t back to 0">Discharge all</button>
      </div>
    {/if}
    <div class="board-foot">
      <Seg label="Current arrows" options={[['conv', 'Conventional current', 'Current'], ['electron', 'Electron flow', 'Electrons'], ['off', 'Off']]} bind:value={prefs.flow} />
      <div class="foot-r">
        <button class="btn" class:primary={prefs.scope} type="button" aria-pressed={prefs.scope} data-sim-toggle onclick={() => (prefs.scope = !prefs.scope)}>Oscilloscope</button>
        <button class="btn" type="button" aria-pressed={prefs.values} data-sim-toggle onclick={() => (prefs.values = !prefs.values)}>{prefs.values ? 'Hide values' : 'Show values'}</button>
        <div class="zoom" role="group" aria-label="Zoom">
          <button class="btn" type="button" aria-label="Zoom out" disabled={zoom <= ZOOMS[0]} onclick={() => step(-1)}>−</button>
          <span>{Math.round(zoom * 100)}%</span>
          <button class="btn" type="button" aria-label="Zoom in" disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onclick={() => step(1)}>+</button>
        </div>
      </div>
    </div>
    {#if prefs.scope && clock}
      <div class="osc-wrap"><div class="ph"><h2>Oscilloscope</h2><span class="score">{prefs.scopePins.filter((k) => ed.c.parts.some((p) => p.id === k.split(':')[0])).length} pinned</span></div><Scope {clock} parts={ed.c.parts} bind:pins={prefs.scopePins} bind:layout={prefs.scopeLayout} /></div>
    {/if}
  </section>

  {#if !persistentPanels}
    <section class="panel inspector" aria-label="Inspector">{@render inspectorContents()}</section>
  {/if}
</main>

{#if persistentPanels}
  <Drawer.PersistentGroup {panes} bind:this={drawer} bind:pane bind:open={panelsOpen} bind:snap label="Circuit panels"
    readSnap={(value) => memory.readSnap(value) === 'expanded' ? 1 : 0}
    onSnap={(value, index) => memory.saveSnap(value, index === 1 ? 'expanded' : 'compact')}>
    {#snippet content(value)}
      {#if value === 'parts'}
        <div class="circuit-drawer-parts">{@render trayContents(true)}</div>
      {:else}
        <div class="circuit-drawer-inspector">{@render inspectorContents()}</div>
      {/if}
    {/snippet}
  </Drawer.PersistentGroup>
{/if}

{#snippet inspectorContents()}
    <div class="ph"><h2>Inspector</h2></div>
    {#if error}<p class="warn insp-err">{error}</p>{/if}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div onpointerdown={(e) => { if (clock && (e.target as Element).closest('input,.seg,.fchip')) holding = true; }}>
    <Inspector {ed} {sol} {clock} bind:pins={prefs.scopePins} onpin={() => (prefs.scope = true)} />
    </div>
{/snippet}
