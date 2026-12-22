<script lang="ts">
  /* Circuit Builder. Three modes with hash routes: #build, #predict, and the I–V Lab as #iv, #emf or #capacitor.
     One switch (+ Unit 4) adds capacitors everywhere: the part, the clock, capacitor questions and the capacitor
     practical. Off, the tool sticks to Units 2 and 3. */
  import { onMount, tick } from 'svelte';
  import { getLayout, onLayout } from '../../lib/layoutChoice';
  import { watchSurface } from '../../lib/surface';
  import { persisted } from '../../lib/persist.svelte';
  import { glint, fadeIn } from '../../lib/motion';
  import { getMinFrameMs } from '../../lib/perf';
  import SimHeader from '../../components/ui/SimHeader.svelte';
  import StatusLine from '../../components/ui/StatusLine.svelte';
  import Build from './Build.svelte';
  import Predict, { type PScore } from './Predict.svelte';
  import Lab from './Lab.svelte';
  import type { Flow } from './Board.svelte';
  import { Editor } from './editor.svelte';
  import { EXAMPLES } from './examples';
  import { solve } from './solve';
  import { Clock, hasCaps, hasAC } from './transient.svelte';
  import Seg from '../../components/ui/Seg.svelte';
  import type { CircuitData } from './parts';
  import { provideKernelTools } from '../../lib/kernel/live';
  import { kernelTools } from './kernel-tools';

  type Mode = 'build' | 'predict' | 'lab';

  const board = persisted<CircuitData & { example: string }>('circuit-board', { ...EXAMPLES[0].data(), example: EXAMPLES[0].id });
  const prefs = persisted<{ flow: Flow; values: boolean; zoom: number; zoomMobile: number; adv: boolean; scope: boolean; scopePins: string[]; scopeLayout: 'overlay' | 'stack' }>('circuit-prefs', { flow: 'conv', values: true, zoom: 1, zoomMobile: 1, adv: false, scope: false, scopePins: [], scopeLayout: 'overlay' });
  const score = persisted<PScore & { cells: number; caps: number }>('circuit-score', { right: 0, total: 0, streak: 0, best: 0, cells: 0, caps: 0 });
  score.streak = 0; // a streak never carries over between visits

  const ed = new Editor(board);
  const clock = new Clock();
  // time runs with a capacitor or an a.c. supply on the board, or while the oscilloscope is open
  const timed = $derived(hasCaps(board) || hasAC(board) || prefs.scope);
  // while the board or inspector is being used the clock holds (Build sets this), as it does when paused
  let holding = $state(false);
  const frozen = $derived(!clock.playing || holding);
  let tickError = $state('');
  // frozen: solve once per edit at the current instant; running: the animation loop provides each frame's solution
  const still = $derived(timed && frozen ? clock.still(board) : null);
  const sol = $derived(timed ? (still ?? clock.sol ?? clock.still(board)) : solve(board));

  let mode = $state<Mode>('build');
  let phone = $state(false), beta = $state(false);
  const persistentBuild = $derived(phone && beta && mode === 'build');
  let sub = $state<'iv' | 'emf' | 'cap'>('iv');

  // while time runs: one solve per animation frame (plus substeps) while Build is open and nothing holds it
  $effect(() => {
    if (!timed || mode !== 'build' || frozen) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      if (document.hidden) { last = now; raf = requestAnimationFrame(loop); return; }
      const minMs = getMinFrameMs();
      if (minMs > 0 && now - last < minMs) { raf = requestAnimationFrame(loop); return; }
      try {
        clock.tick($state.snapshot(board) as CircuitData, Math.min(0.05, (now - last) / 1000), ed.sel?.t === 'part' ? ed.sel.id : null);
      } catch (e) {
        // never let a bad step take the page down: stop time and say so
        console.error(e); clock.playing = false; tickError = 'The simulation hit a problem and was paused. Undo the last change, or press Play to try again.';
        return;
      }
      last = now; raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });
  $effect(() => { if (clock.playing) tickError = ''; });
  // switching Unit 4 off leaves nothing pointing at the capacitor practical
  $effect(() => { if (!prefs.adv && sub === 'cap') sub = 'iv'; });
  const views: Record<Mode, HTMLElement | undefined> = $state({ build: undefined, predict: undefined, lab: undefined });

  const TABS = [['build', 'Build'], ['predict', 'Predict'], ['lab', 'I–V Lab', 'Lab']] as const;
  const INFO: Record<Mode, [string, string]> = {
    build: ['Build', 'Add parts, drag between terminals to wire them, and watch the meters.'],
    predict: ['Predict', 'Work out the hidden meter reading, then check it on the live circuit.'],
    lab: ['I–V Lab', 'Take readings, plot the graph and explain its shape.'],
  };

  const meters = $derived(board.parts.filter((p) => p.kind === 'ammeter' || p.kind === 'voltmeter').length);
  const stats = $derived.by((): [string, string | number][] => {
    switch (mode) {
      case 'predict': return [['Correct', `${score.right}/${score.total}`], ['Streak', score.streak], ['Best', score.best]];
      case 'lab': return sub === 'emf' ? [['Cells measured', score.cells]] : sub === 'cap' ? [['Capacitors measured', score.caps]] : [['Parts to test', 6]];
      default: return [['Parts', board.parts.length], ['Wires', board.wires.length], ['Meters', meters]];
    }
  });

  function setMode(m: Mode) {
    const prev = mode;
    mode = m;
    if (prev !== m) tick().then(() => fadeIn(views[m]?.firstElementChild as HTMLElement));
  }

  /* routing */
  function fromHash() {
    const h = location.hash.slice(1);
    if (h === 'iv' || h === 'emf') { sub = h; setMode('lab'); }
    else if (h === 'capacitor') { prefs.adv = true; sub = 'cap'; setMode('lab'); }
    else setMode(h === 'predict' ? 'predict' : 'build');
  }
  fromHash(); // read the starting route before the effect below starts writing it
  $effect(() => { const h = '#' + (mode === 'lab' ? (sub === 'cap' ? 'capacitor' : sub) : mode); if (location.hash !== h) history.replaceState(null, '', h); });

  onMount(() => {
    beta = getLayout() === 'next';
    const stopLayout = onLayout((layout) => { beta = layout === 'next'; });
    const stopSurface = watchSurface(({ surface }) => { phone = surface === 'phone'; });
    addEventListener('hashchange', fromHash);
    glint('.pbtn,.exbtn,.tp-row,.qpanel');
    // Kernel, the site's AI tutor, can build and change circuits on the Build board while this page is open
    const unprovide = provideKernelTools('circuit', 'The Circuit Builder lab is open. With the circuit_ tools you can read the board and its meters, build a circuit on it from a loop expression, change, add or remove parts, load an example, run time for capacitors, and switch tabs; the student sees every change on screen and can Undo it.',
      kernelTools({
        ed, board, prefs, clock, EXAMPLES,
        sol: () => (timed ? clock.still(board) : solve(board)),
        timed: () => timed,
        view: () => ({ mode, sub }),
        go: (m, s) => { if (s) sub = s; setMode(m); },
      }));
    return () => { stopLayout(); stopSurface(); unprovide(); removeEventListener('hashchange', fromHash); };
  });
</script>

<SimHeader title="Circuit Builder" eyebrow="Edexcel IAL Physics · {prefs.adv ? 'Units 2, 3, 4 & 6 · Circuits and capacitors' : 'Units 2 & 3 · Electric circuits'}"
  back={{ href: '/physics/', label: 'Arsenal' }} tabs={TABS} value={mode} onselect={setMode} />
<StatusLine label={INFO[mode][0]} hint={INFO[mode][1]} {stats} />
{#if !persistentBuild}
<div class="scope">
  <span>Syllabus</span>
  <Seg label="Syllabus" options={[['core', 'Units 2 & 3'], ['adv', '+ Unit 4: capacitors', '+ Capacitors']]} value={prefs.adv ? 'adv' : 'core'} onchange={(v) => (prefs.adv = v === 'adv')} />
</div>
{/if}

<div bind:this={views.build}><Build persistentPanels={persistentBuild} {ed} {sol} {prefs} clock={timed ? clock : null} bind:holding error={tickError} bind:example={board.example} hidden={mode !== 'build'} /></div>
<div bind:this={views.predict}><Predict {score} flow={prefs.flow} adv={prefs.adv} hidden={mode !== 'predict'} /></div>
<div bind:this={views.lab}><Lab bind:sub flow={prefs.flow} adv={prefs.adv} hidden={mode !== 'lab'} onfit={() => score.cells++} oncap={() => score.caps++} /></div>
