<script lang="ts">
  /* Fields Lab: Edexcel IAL Physics Unit 4 (Electric & Magnetic Fields, EM Induction) + Unit 5 (Gravitational Fields).
     Tabs with hash routes: #electric, #magnetic, #lorentz, #induction, #gravity, #practice. */
  import { onMount, tick } from 'svelte';
  import { getLayout, initLayout, onLayout } from '../../lib/layoutChoice';
  import { getSurface, initSurface, onSurface } from '../../lib/surface';
  import { persisted } from '../../lib/persist.svelte';
  import { glint, fadeIn } from '../../lib/motion';
  import SimHeader from '../../components/ui/SimHeader.svelte';
  import StatusLine from '../../components/ui/StatusLine.svelte';
  import Electric, { ELECTRIC_PREFS, type ElectricPrefs } from './Electric.svelte';
  import Magnetic, { MAG_PREFS, type MagPrefs } from './Magnetic.svelte';
  import Lorentz, { LORENTZ_PREFS, type LorentzPrefs } from './Lorentz.svelte';
  import Induction, { IND_PREFS, type IndPrefs } from './Induction.svelte';
  import Gravity, { GRAVITY_PREFS, type GravityPrefs } from './Gravity.svelte';
  import Practice, { type PScore } from './Practice.svelte';
  import type { Topic } from './practice';
  import { provideFieldsTools } from './kernel';

  type Mode = 'electric' | 'magnetic' | 'lorentz' | 'induction' | 'gravity' | 'practice';
  type Stats = [string, string | number][];

  const elec = persisted<ElectricPrefs>('fields-electric', ELECTRIC_PREFS);
  const mag = persisted<MagPrefs>('fields-magnetic', MAG_PREFS);
  const lor = persisted<LorentzPrefs>('fields-lorentz', LORENTZ_PREFS);
  const ind = persisted<IndPrefs>('fields-induction', IND_PREFS);
  const grav = persisted<GravityPrefs>('fields-gravity', GRAVITY_PREFS);
  const score = persisted<PScore>('fields-score', { right: 0, total: 0, streak: 0, best: 0 });
  const topic = persisted<{ t: Topic | 'all' }>('fields-topic', { t: 'all' });
  score.streak = 0;

  let mode = $state<Mode>('electric');
  const views: Record<Mode, HTMLElement | undefined> = $state({
    electric: undefined, magnetic: undefined, lorentz: undefined, induction: undefined, gravity: undefined, practice: undefined,
  });
  let elecCmp = $state<Electric>(), magCmp = $state<Magnetic>(), lorCmp = $state<Lorentz>();
  let indCmp = $state<Induction>(), gravCmp = $state<Gravity>(), practiceCmp = $state<Practice>();

  const TABS = [
    ['electric', 'Electric fields', 'Electric'],
    ['magnetic', 'Magnetic & F=BIL', 'Magnetic'],
    ['lorentz', 'Charged particles', 'BQv'],
    ['induction', 'EM induction', 'Induction'],
    ['gravity', 'Gravity vs Electric', 'Gravity'],
    ['practice', 'Practice', 'Quiz'],
  ] as const;

  const INFO: Record<Mode, [string, string]> = {
    electric: ['Electric fields', 'Drag +Q/−Q charges and the +q probe directly, release test charges, or explore parallel plates (E = V/d).'],
    magnetic: ['Magnetic fields', 'Drag & rotate bar magnets with live field lines and compasses, explore the catapult field & DC motor, or view 3D F = BIL sin θ.'],
    lorentz: ['Charged particles', 'Fire e⁻, p⁺ and α into a live bubble chamber (r = mv/BQ) or tune a velocity selector & mass spectrometer (v = E/B).'],
    induction: ['EM induction', 'Grab and plunge a magnet through a coil (live galvanometer & Lenz’s law), drop magnets in eddy-current tubes, or crank an AC generator.'],
    gravity: ['Gravity vs Electric', 'Orbit a 3D gravitational potential well (−GM/r), test geostationary altitude, and compare gravity with electric fields.'],
    practice: ['Practice', 'Answer exam-style WPH14 / WPH15 fields questions, then check the working.'],
  };

  let stats = $state<Record<Mode, Stats>>({
    electric: [], magnetic: [], lorentz: [], induction: [], gravity: [], practice: [],
  });

  const shown = $derived<Stats>(
    mode === 'practice'
      ? [['Correct', `${score.right}/${score.total}`], ['Streak', score.streak], ['Best', score.best]]
      : stats[mode]
  );

  function setMode(m: Mode) {
    const prev = mode;
    mode = m;
    if (prev !== m) tick().then(() => fadeIn(views[m]?.firstElementChild as HTMLElement));
  }

  const MODES = TABS.map((t) => t[0]) as readonly Mode[];
  function fromHash() {
    const h = location.hash.slice(1) as Mode;
    setMode(MODES.includes(h) ? h : 'electric');
  }
  fromHash();
  $effect(() => { const h = '#' + mode; if (location.hash !== h) history.replaceState(null, '', h); });

  let phoneDrawer = $state(false);
  onMount(() => {
    initLayout(); initSurface();
    const update = () => { phoneDrawer = getLayout() === 'next' && getSurface().surface === 'phone'; };
    update();
    const stopLayout = onLayout(update), stopSurface = onSurface(update);
    addEventListener('hashchange', fromHash);
    glint('.panel,.qpanel');
    const unprovide = provideFieldsTools({
      getMode: () => mode, setMode, elec, mag, lor, ind, grav, score, topic,
      cmp: {
        elec: () => elecCmp, mag: () => magCmp, lor: () => lorCmp,
        ind: () => indCmp, grav: () => gravCmp, practice: () => practiceCmp,
      },
    });
    return () => { stopLayout(); stopSurface(); removeEventListener('hashchange', fromHash); unprovide(); };
  });
</script>

<SimHeader title="Fields Lab" eyebrow="Edexcel IAL Physics · Units 4 & 5 · Electric, magnetic & gravitational fields"
  back={{ href: '/physics/', label: 'Arsenal' }} tabs={TABS} value={mode} onselect={setMode}
  smoothMobileModes
  beforeMobileModeOpen={() => window.dispatchEvent(new Event('arsenal-sim-dismiss-drawer'))} />
<StatusLine label={INFO[mode][0]} hint={INFO[mode][1]} stats={shown} />

<div bind:this={views.electric}><Electric {phoneDrawer} bind:this={elecCmp} prefs={elec} hidden={mode !== 'electric'} bind:stats={stats.electric} /></div>
<div bind:this={views.magnetic}><Magnetic {phoneDrawer} bind:this={magCmp} prefs={mag} hidden={mode !== 'magnetic'} bind:stats={stats.magnetic} /></div>
<div bind:this={views.lorentz}><Lorentz {phoneDrawer} bind:this={lorCmp} prefs={lor} hidden={mode !== 'lorentz'} bind:stats={stats.lorentz} /></div>
<div bind:this={views.induction}><Induction {phoneDrawer} bind:this={indCmp} prefs={ind} hidden={mode !== 'induction'} bind:stats={stats.induction} /></div>
<div bind:this={views.gravity}><Gravity {phoneDrawer} bind:this={gravCmp} prefs={grav} hidden={mode !== 'gravity'} bind:stats={stats.gravity} /></div>
<div bind:this={views.practice}><Practice bind:this={practiceCmp} {score} bind:topic={topic.t} hidden={mode !== 'practice'} /></div>
