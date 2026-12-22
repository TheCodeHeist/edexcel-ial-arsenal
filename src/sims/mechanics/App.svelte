<script lang="ts">
  /* Mechanics Lab: Edexcel IAL Mathematics Mechanics 1–3 (WME01, WME02, WME03).
     Hash-routed tabs: #inclined #pulleys #moments #collisions #com #circle #elastic #practice. */
  import { onMount, tick } from 'svelte';
  import { getLayout, onLayout } from '../../lib/layoutChoice';
  import { getSurface, onSurface } from '../../lib/surface';
  import { persisted } from '../../lib/persist.svelte';
  import { glint, fadeIn } from '../../lib/motion';
  import { keyReady } from '../../lib/ai';
  import { kernel, newChat, openKernel, refreshAccount, send } from '../../lib/kernel/store.svelte';
  import SimHeader from '../../components/ui/SimHeader.svelte';
  import StatusLine from '../../components/ui/StatusLine.svelte';
  import AskElsewhere from '../../components/kernel/AskElsewhere.svelte';
  import { askPrompt } from '../../lib/kernel/handoff';
  import InclinedPlane, { INCLINED_PREFS, type InclinedPrefs } from './InclinedPlane.svelte';
  import Pulleys, { PULLEY_PREFS, type PulleyPrefs } from './Pulleys.svelte';
  import Moments, { MOMENT_PREFS, type MomentPrefs } from './Moments.svelte';
  import Collisions, { COLLISION_PREFS, type CollisionPrefs } from './Collisions.svelte';
  import CentreOfMass, { COM_PREFS, type ComPrefs } from './CentreOfMass.svelte';
  import CircularMotion, { CIRCLE_PREFS, type CirclePrefs } from './CircularMotion.svelte';
  import ElasticShm, { ELASTIC_PREFS, type ElasticPrefs } from './ElasticShm.svelte';
  import Practice, { type PScore } from './Practice.svelte';
  import { type Topic } from './practice';
  import {
    provideMechanicsTools, formatInclined, formatPulley, formatMoments, formatCollision,
    formatCom, formatCircle, formatElastic, type MechanicsMode,
  } from './kernel';

  type Stats = [string, string | number][];

  const inclinedP = persisted<InclinedPrefs>('mechanics-inclined', INCLINED_PREFS);
  const pulleyP = persisted<PulleyPrefs>('mechanics-pulleys', PULLEY_PREFS);
  const momentP = persisted<MomentPrefs>('mechanics-moments', MOMENT_PREFS);
  const collisionP = persisted<CollisionPrefs>('mechanics-collisions', COLLISION_PREFS);
  const comP = persisted<ComPrefs>('mechanics-com', COM_PREFS);
  const circleP = persisted<CirclePrefs>('mechanics-circle', CIRCLE_PREFS);
  const elasticP = persisted<ElasticPrefs>('mechanics-elastic', ELASTIC_PREFS);
  const score = persisted<PScore>('mechanics-score', { right: 0, total: 0, streak: 0, best: 0 });
  const topic = persisted<{ t: Topic | 'all' }>('mechanics-topic', { t: 'all' });
  score.streak = 0;

  let mode = $state<MechanicsMode>('inclined');
  let aiNotice = $state('');
  let phoneBeta = $state(false);
  const views: Record<MechanicsMode, HTMLElement | undefined> = $state({
    inclined: undefined, pulleys: undefined, moments: undefined, collisions: undefined,
    com: undefined, circle: undefined, elastic: undefined, practice: undefined,
  });

  const TABS = [
    ['inclined', 'Slopes & work', 'Slopes'],
    ['pulleys', 'Pulleys', 'Pulley'],
    ['moments', 'Moments & ladders', 'Moments'],
    ['collisions', 'Collisions', 'Impact'],
    ['com', 'Centre of mass', 'CoM'],
    ['circle', 'Circular motion', 'Circle'],
    ['elastic', 'Elastic & SHM', 'SHM'],
    ['practice', 'Practice', 'Quiz'],
  ] as const;

  const INFO: Record<MechanicsMode, [string, string]> = {
    inclined: ['Inclined planes, friction & work–energy', 'Resolve R perpendicular, compare F ≤ μR, animate acceleration, and track ΔKE + ΔGPE + friction work.'],
    pulleys: ['Pulleys & connected particles', 'Atwood machines, rough tables and slopes: F = ma equations, pulley forces, and slack-string follow-through.'],
    moments: ['Moments, tilting beams & ladders', 'Take moments about supports or the base to test tilting and limiting ladder friction.'],
    collisions: ['Collisions, restitution & 2D impulse', 'Conservation of momentum, Newton’s Law of Restitution, wall rebounds, double impacts, and i/j vector impulse.'],
    com: ['Centres of mass (2D laminas & 3D solids)', 'Tabulate Aᵢxᵢ and formula-book centroids (¼h, ⅜r, ½r, ⅓h), hang laminas from pivots, and test toppling angles.'],
    circle: ['Circular motion (vertical, conical, banked)', 'Critical speeds √(5gr) vs √(4gr), parabolic departure after slack strings, conical pendulums and banked tracks.'],
    elastic: ['Elastic strings, springs & vertical SHM', 'Hooke’s law equilibrium, SHM ω = √(λ/ml), mechanical energy conservation, and slack string free-fall cycles.'],
    practice: ['Practice (M1–M3)', 'Procedurally generated Edexcel Mechanics questions (g = 9.8 m s⁻²) with full working and topic links.'],
  };

  let stats = $state<Record<MechanicsMode, Stats>>({
    inclined: [], pulleys: [], moments: [], collisions: [], com: [], circle: [], elastic: [], practice: [],
  });
  const shown = $derived<Stats>(
    mode === 'practice'
      ? [['Correct', `${score.right}/${score.total}`], ['Streak', score.streak], ['Best', score.best]]
      : stats[mode],
  );

  function setMode(m: MechanicsMode) {
    const prev = mode;
    mode = m;
    if (prev !== m) tick().then(() => fadeIn(views[m]?.firstElementChild as HTMLElement));
  }

  const MODES = TABS.map((t) => t[0]) as readonly MechanicsMode[];
  function fromHash() {
    const h = location.hash.slice(1) as MechanicsMode;
    setMode(MODES.includes(h) ? h : 'inclined');
  }
  fromHash();
  $effect(() => {
    const h = '#' + mode;
    if (location.hash !== h) history.replaceState(null, '', h);
  });

  function currentStateText(): string {
    const head = `Tab: ${INFO[mode][0]} (#${mode}).`;
    switch (mode) {
      case 'inclined': return head + '\n' + formatInclined(inclinedP);
      case 'pulleys': return head + '\n' + formatPulley(pulleyP);
      case 'moments': return head + '\n' + formatMoments(momentP);
      case 'collisions': return head + '\n' + formatCollision(collisionP);
      case 'com': return head + '\n' + formatCom(comP);
      case 'circle': return head + '\n' + formatCircle(circleP);
      case 'elastic': return head + '\n' + formatElastic(elasticP);
      default:
        return `${head}\nPractice topic: ${topic.t}. Score: ${score.right}/${score.total}, streak ${score.streak}.`;
    }
  }

  async function askKernelExplain() {
    aiNotice = '';
    let ready = !!keyReady();
    if (keyReady() === null) {
      if (kernel.user === undefined) await refreshAccount();
      ready = kernel.user !== null && kernel.user !== undefined;
    }
    openKernel('chat');
    if (!ready) {
      aiNotice = 'Sign in to Puter (or add your own AI key) in Kernel first to ask for an explanation.';
      return;
    }
    newChat();
    send('Read the current Mechanics Lab state with mechanics_state and walk through the Edexcel M1–M3 equations of motion, force/moment resolution, and common mark-scheme traps (using g = 9.8).');
  }

  const registerTools = () => provideMechanicsTools({
    getState: currentStateText,
    openTab: async (m, tp) => {
      if (m === 'practice' && tp) topic.t = tp;
      setMode(m);
      await tick();
    },
    inclined: inclinedP,
    pulley: pulleyP,
    moment: momentP,
    collision: collisionP,
    com: comP,
    circle: circleP,
    elastic: elasticP,
  });

  onMount(() => {
    function updateSurface() { phoneBeta = getLayout() === 'next' && getSurface().surface === 'phone'; }
    const stopLayout = onLayout(updateSurface), stopSurface = onSurface(updateSurface);
    updateSurface();
    addEventListener('hashchange', fromHash);
    glint('.panel,.qpanel');
    const unprovide = registerTools();
    return () => {
      removeEventListener('hashchange', fromHash);
      stopLayout();
      stopSurface();
      unprovide();
    };
  });
</script>

<SimHeader
  title="Mechanics Lab"
  eyebrow="Edexcel IAL Mathematics · M1–M3 (WME01–WME03) · Slopes, pulleys, moments, collisions, CoM, circular motion & SHM"
  back={{ href: '/maths/', label: 'Arsenal' }}
  tabs={TABS}
  value={mode}
  onselect={setMode}
  smoothMobileModes
  beforeMobileModeOpen={() => window.dispatchEvent(new Event('arsenal-sim-dismiss-drawer'))}
/>
<StatusLine label={INFO[mode][0]} hint={INFO[mode][1]} stats={shown} />

<div class="mc-ai-bar">
  <span class="mc-ai-note">{aiNotice}</span>
  <span class="kx-ask-pair">
    <button type="button" class="btn sm mc-ai-btn" onclick={askKernelExplain} title="Ask Kernel to explain the current mechanics setup">
      <svg class="mc-twinkle" viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
        <path d="M12 2l2.1 5.9L20 10l-5.9 2.1L12 18l-2.1-5.9L4 10l5.9-2.1L12 2z" />
        <path d="M19 15l1 2.5L22.5 18.5 20 19.5 19 22l-1-2.5-2.5-1 2.5-1L19 15z" opacity=".8" />
      </svg>
      Explain with Kernel
    </button>
    <AskElsewhere sm prompt={() => askPrompt({ ask: 'Walk me through the Edexcel M1–M3 equations of motion, force and moment resolution behind this setup, and the common mark-scheme traps (use g = 9.8).', page: { name: 'Mechanics Lab', state: currentStateText() } })} />
  </span>
</div>

<div bind:this={views.inclined}><InclinedPlane {phoneBeta} prefs={inclinedP} hidden={mode !== 'inclined'} bind:stats={stats.inclined} /></div>
<div bind:this={views.pulleys}><Pulleys {phoneBeta} prefs={pulleyP} hidden={mode !== 'pulleys'} bind:stats={stats.pulleys} /></div>
<div bind:this={views.moments}><Moments {phoneBeta} prefs={momentP} hidden={mode !== 'moments'} bind:stats={stats.moments} /></div>
<div bind:this={views.collisions}><Collisions {phoneBeta} prefs={collisionP} hidden={mode !== 'collisions'} bind:stats={stats.collisions} /></div>
<div bind:this={views.com}><CentreOfMass {phoneBeta} prefs={comP} hidden={mode !== 'com'} bind:stats={stats.com} /></div>
<div bind:this={views.circle}><CircularMotion {phoneBeta} prefs={circleP} hidden={mode !== 'circle'} bind:stats={stats.circle} /></div>
<div bind:this={views.elastic}><ElasticShm {phoneBeta} prefs={elasticP} hidden={mode !== 'elastic'} bind:stats={stats.elastic} /></div>
<div bind:this={views.practice}><Practice {score} bind:topic={topic.t} hidden={mode !== 'practice'} /></div>
