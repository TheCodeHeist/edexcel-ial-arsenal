<script lang="ts">
  /* Global Command Palette (Ctrl+K / ⌘K or top-bar search button).
     Jump to any lab or lab tab, page, past paper, topic, resource or quick action (ranked by lib/searchIndex.ts). */
  import { onMount, tick } from 'svelte';
  import { TOOLS } from '../../data/tools';
  import { PAPER_SUBJECTS } from '../../data/paperSubjects';
  import { setPreset } from '../../lib/perf';
  import { getTheme, setTheme } from '../../lib/theme';
  import { getA11y, setA11y, focusTrap } from '../../lib/a11y';
  import { indexItems, rank, type CmdItem } from '../../lib/searchIndex';
  import { getLayout, setLayout, mapHrefToLayout } from '../../lib/layoutChoice';

  let open = $state(false);
  let q = $state('');
  let sel = $state(0);
  let inputEl = $state<HTMLInputElement>();

  const SUBTABS: Omit<CmdItem, 'id'>[] = [
    { title: '2D Grapher, Presets & Equation Tester', sub: 'Graph Lab', tag: 'Maths', keywords: '2d graph curve cubic trig parametric polar implicit asymptotes roots turning points test equation geogebra photo', href: '/maths/graph-lab/#2d' },
    { title: '3D Grapher (Vectors, Planes & Surfaces)', sub: 'Graph Lab', tag: 'Maths', keywords: '3d graph vector line plane surface fp3 p4 intersection geogebra', href: '/maths/graph-lab/#3d' },
    { title: 'Bubble Sort, Quick Sort & Binary Search', sub: 'Decision Lab', tag: 'Maths', keywords: 'd1 sorting bubble quick sort pivot binary search algorithm', href: '/maths/decision-lab/#sort' },
    { title: 'Bin Packing', sub: 'Decision Lab', tag: 'Maths', keywords: 'd1 bin packing first fit decreasing full bin lower bound', href: '/maths/decision-lab/#bins' },
    { title: 'Kruskal & Prim (Minimum Spanning Tree)', sub: 'Decision Lab', tag: 'Maths', keywords: 'd1 mst minimum spanning tree kruskal prim matrix', href: '/maths/decision-lab/#trees' },
    { title: 'Dijkstra’s Algorithm', sub: 'Decision Lab', tag: 'Maths', keywords: 'd1 dijkstra shortest path working values', href: '/maths/decision-lab/#dijkstra' },
    { title: 'Route Inspection & Travelling Salesman', sub: 'Decision Lab', tag: 'Maths', keywords: 'd1 chinese postman route inspection odd vertices tsp nearest neighbour lower bound', href: '/maths/decision-lab/#routes' },
    { title: 'Critical Path Analysis & Gantt Charts', sub: 'Decision Lab', tag: 'Maths', keywords: 'd1 cpa critical path float early late event gantt cascade', href: '/maths/decision-lab/#cpa' },
    { title: 'Linear Programming', sub: 'Decision Lab', tag: 'Maths', keywords: 'd1 lp linear programming feasible region objective line vertex method', href: '/maths/decision-lab/#lp' },
    { title: 'Distributions & S2 Approximations', sub: 'Stats Lab', tag: 'Maths', keywords: 's1 s2 normal binomial poisson uniform continuity correction approximation z score', href: '/maths/stats-lab/#dist' },
    { title: 'Hypothesis Testing & χ² Tables', sub: 'Stats Lab', tag: 'Maths', keywords: 's2 s3 hypothesis test critical region actual significance chi squared goodness of fit contingency pooling', href: '/maths/stats-lab/#tests' },
    { title: 'Correlation, Regression & Spearman', sub: 'Stats Lab', tag: 'Maths', keywords: 's1 s3 pmcc regression line residuals coding spearman rank correlation scatter', href: '/maths/stats-lab/#corr' },
    { title: 'Box Plots, Outliers & Coding', sub: 'Stats Lab', tag: 'Maths', keywords: 's1 box plot quartiles iqr outliers fences skewness linear coding variance standard deviation', href: '/maths/stats-lab/#data' },
    { title: 'Venn Diagrams & Bayes Trees', sub: 'Stats Lab', tag: 'Maths', keywords: 's1 probability venn diagram tree bayes conditional independence mutually exclusive', href: '/maths/stats-lab/#prob' },
    { title: 'Central Limit Theorem & Confidence Intervals', sub: 'Stats Lab', tag: 'Maths', keywords: 's3 clt central limit theorem sampling distribution standard error unbiased variance confidence interval', href: '/maths/stats-lab/#clt' },
    { title: 'Stats Practice (S1–S3)', sub: 'Stats Lab', tag: 'Maths', keywords: 's1 s2 s3 statistics quiz exam questions', href: '/maths/stats-lab/#practice' },
    { title: 'Inclined Planes, Friction & Work–Energy', sub: 'Mechanics Lab', tag: 'Maths', keywords: 'm1 m2 inclined plane slope friction coefficient limiting equilibrium work energy power', href: '/maths/mechanics-lab/#inclined' },
    { title: 'Pulleys & Connected Particles', sub: 'Mechanics Lab', tag: 'Maths', keywords: 'm1 pulley atwood table slope tension connected particles slack string', href: '/maths/mechanics-lab/#pulleys' },
    { title: 'Moments, Tilting Beams & Ladders', sub: 'Mechanics Lab', tag: 'Maths', keywords: 'm1 m2 moments rigid body beam supports tilting ladder friction equilibrium', href: '/maths/mechanics-lab/#moments' },
    { title: 'Collisions, Restitution & 2D Impulse', sub: 'Mechanics Lab', tag: 'Maths', keywords: 'm1 m2 collisions impulse momentum restitution wall rebound successive impacts', href: '/maths/mechanics-lab/#collisions' },
    { title: 'Centres of Mass (2D Laminas & 3D Solids)', sub: 'Mechanics Lab', tag: 'Maths', keywords: 'm2 m3 centre of mass lamina triangle cone hemisphere hanging toppling', href: '/maths/mechanics-lab/#com' },
    { title: 'Circular Motion (Vertical, Conical, Banked)', sub: 'Mechanics Lab', tag: 'Maths', keywords: 'm3 circular motion vertical circle slack string rod conical pendulum banked track', href: '/maths/mechanics-lab/#circle' },
    { title: 'Elastic Strings, Springs & SHM', sub: 'Mechanics Lab', tag: 'Maths', keywords: 'm3 hookes law modulus elastic potential energy shm simple harmonic motion', href: '/maths/mechanics-lab/#elastic' },
    { title: 'Mechanics Practice (M1–M3)', sub: 'Mechanics Lab', tag: 'Maths', keywords: 'm1 m2 m3 mechanics quiz exam questions', href: '/maths/mechanics-lab/#practice' },
    { title: 'VSEPR Shapes & Polarity', sub: 'Atoms & Bonding Lab', tag: 'Chem', keywords: 'vsepr bond angle lone pair dipole tetrahedral', href: '/chemistry/atoms-bonding-lab/#shapes' },
    { title: 'Quantum Orbitals & Electron Config', sub: 'Atoms & Bonding Lab', tag: 'Chem', keywords: 'orbitals s p d cr cu aufbau hunds', href: '/chemistry/atoms-bonding-lab/#orbitals' },
    { title: 'Ionisation Energies', sub: 'Atoms & Bonding Lab', tag: 'Chem', keywords: 'ionisation ie successive period 3', href: '/chemistry/atoms-bonding-lab/#ie' },
    { title: '3D Crystal Lattices', sub: 'Atoms & Bonding Lab', tag: 'Chem', keywords: 'lattice diamond graphite nacl metallic shear', href: '/chemistry/atoms-bonding-lab/#lattices' },
    { title: 'Intermolecular Forces', sub: 'Atoms & Bonding Lab', tag: 'Chem', keywords: 'imf hydrogen bonding london dispersion boiling point', href: '/chemistry/atoms-bonding-lab/#imf' },
    { title: '3D Mass Spectrometer', sub: 'Atoms & Bonding Lab', tag: 'Chem', keywords: 'mass spec isotope m/z fragmentation', href: '/chemistry/atoms-bonding-lab/#ms' },
    { title: 'Calorimetry & Cooling Curves', sub: 'Energetics Lab', tag: 'Chem', keywords: 'calorimetry cp2 q=mcdt enthalpy cooling curve', href: '/chemistry/energetics-lab/#calorimetry' },
    { title: 'Hess’s Law Cycles', sub: 'Energetics Lab', tag: 'Chem', keywords: 'hess formation combustion cycle', href: '/chemistry/energetics-lab/#hess' },
    { title: 'Born–Haber Staircase', sub: 'Energetics Lab', tag: 'Chem', keywords: 'born haber lattice energy polarisation covalent character', href: '/chemistry/energetics-lab/#bh' },
    { title: 'Entropy & Gibbs Free Energy (ΔG)', sub: 'Energetics Lab', tag: 'Chem', keywords: 'entropy gibbs dg dh tds feasible', href: '/chemistry/energetics-lab/#entropy' },
    { title: 'Maxwell–Boltzmann & Collisions', sub: 'Kinetics Lab', tag: 'Chem', keywords: 'maxwell boltzmann activation energy collision', href: '/chemistry/kinetics-lab/#collide' },
    { title: 'Rate Equations, Orders & Arrhenius', sub: 'Kinetics Lab', tag: 'Chem', keywords: 'orders half-life arrhenius rate constant', href: '/chemistry/kinetics-lab/#orders' },
    { title: 'SN1 & SN2 Mechanisms', sub: 'Kinetics Lab', tag: 'Chem', keywords: 'sn1 sn2 nucleophilic substitution rds', href: '/chemistry/kinetics-lab/#mechanism' },
    { title: 'Dynamic Equilibrium & Le Chatelier', sub: 'Kinetics Lab', tag: 'Chem', keywords: 'equilibrium kc kp le chatelier haber', href: '/chemistry/kinetics-lab/#equil' },
    { title: 'Organic Synthesis & Identification', sub: 'Carbon Alchemy', tag: 'Chem', keywords: 'organic synthesis reflux tollens fehling bromine', href: '/chemistry/carbon-alchemy/' },
    { title: 'Transition Metal Ion Bench', sub: 'd-Block Colour Bench', tag: 'Chem', keywords: 'transition metal ligand complex precipitate colour', href: '/chemistry/d-block-colour-bench/' },
    { title: 'Capacitor Discharge Lab', sub: 'Circuit Builder', tag: 'Phys', keywords: 'capacitor rc time constant exponential discharge', href: '/physics/circuit-builder/#capacitor' },
    { title: 'I–V Characteristics & Internal Resistance', sub: 'Circuit Builder', tag: 'Phys', keywords: 'iv diode filament lamp emf internal resistance', href: '/physics/circuit-builder/#iv' },
    { title: 'Standing Waves & Resonance', sub: 'Waves Lab', tag: 'Phys', keywords: 'standing wave harmonic node antinode cp5', href: '/physics/waves-lab/#standing' },
    { title: 'Diffraction Grating & de Broglie', sub: 'Waves Lab', tag: 'Phys', keywords: 'grating nlambda d sin theta electron diffraction', href: '/physics/waves-lab/#grating' },
    { title: 'Photoelectric Effect & Line Spectra', sub: 'Waves Lab', tag: 'Phys', keywords: 'photoelectric work function stopping potential photon', href: '/physics/waves-lab/#photon' },
    { title: 'Ripple Tank Interference', sub: 'Waves Lab', tag: 'Phys', keywords: 'ripple tank double slit huygens path difference', href: '/physics/waves-lab/#ripple' },
    { title: 'Linac & Cyclotron Accelerators', sub: 'Particle Lab', tag: 'Phys', keywords: 'accelerator linac cyclotron electron gun', href: '/physics/particle-lab/#accel' },
    { title: 'Cloud & Bubble Chamber Detectors', sub: 'Particle Lab', tag: 'Phys', keywords: 'detector magnetic track r=p/bq pair production', href: '/physics/particle-lab/#detect' },
    { title: 'Quarks, Leptons & Conservation Rules', sub: 'Particle Lab', tag: 'Phys', keywords: 'quark lepton baryon meson baryon number strangeness', href: '/physics/particle-lab/#zoo' },
    { title: 'HR Diagram & Star Life Cycle', sub: 'Star Lab', tag: 'Phys', keywords: 'hr diagram supernova white dwarf black hole cepheid', href: '/physics/star-lab/#life' },
    { title: 'Binary Stars & Eclipsing Curves', sub: 'Star Lab', tag: 'Phys', keywords: 'binary star doppler shift type ia', href: '/physics/star-lab/#binary' },
    { title: 'Hubble’s Law & Dark Matter', sub: 'Star Lab', tag: 'Phys', keywords: 'hubble redshift cosmology dark matter fate', href: '/physics/star-lab/#hubble' },
  ];

  /* Every view of every subject. The addresses are the Classic ones; mapHrefToLayout turns them into the redesign's. */
  const VIEWS: [path: string, title: string, sub: string, keywords: string][] = [
    ['', 'Past Papers', 'Every paper, question by question, with mark schemes', 'past papers solve answer questions mark schemes qp ms pdf print series'],
    ['topics/', 'Practice by Topic', 'Past-paper questions sorted by spec point', 'topics topical practice spec points questions'],
    ['mock/', 'Mock Paper', 'Real questions, your units, a timer', 'mock exam test generator timer practice solve random print pdf'],
    ['bank/', 'Question Bank', 'Search, filter and print questions', 'question bank search filter questions print pdf worksheet topical'],
    ['insights/', 'Insights', 'What comes up, and what hasn’t lately', 'insights heuristics analysis repeats recurring frequency trends heatmap predictions'],
    ['resources/', 'Resources', 'Videos and notes picked by students', 'resources videos notes lectures guides learn revision'],
  ];
  const PAGES: CmdItem[] = [
    ...PAPER_SUBJECTS.flatMap((s) => {
      const n = TOOLS.filter((t) => t.subject === s.id).length;
      const codes = `${s.name} ${s.short} ${s.units.map((u) => `${u.code} ${u.badge}`).join(' ')}`;
      return [
        // Biology has no Classic subject page, so its address is already the redesign's
        { id: `hub-${s.id}`, title: s.name, sub: n ? `All ${n} ${s.name} tools, past papers and more` : 'Past papers, topics, mocks and more', tag: 'Hub', subject: s.id, boost: 3,
          keywords: `${codes} hub subject units tools labs home`, href: s.tools ? `/${s.id}/` : `/next/${s.id}/` },
        ...VIEWS.map(([path, title, sub, kw]) => ({ id: `view-${s.id}-${path || 'papers'}`, title: `${s.name} ${title}`, sub, tag: 'Page', subject: s.id, boost: 2,
          keywords: `${kw} ${codes}`, href: `/papers/${s.id}/${path}` })),
      ];
    }),
    { id: 'pg-home', title: 'Home', sub: 'Subjects and every tool', tag: 'Page', keywords: 'home start index all tools labs', href: '/' },
    { id: 'pg-about', title: 'About', sub: 'What this site is and who makes it', tag: 'Page', keywords: 'about credits sources who made team licence contact', href: '/about/' },
    { id: 'pg-contribute', title: 'Contribute', sub: 'Suggest a fix, a video or notes. No coding needed', tag: 'Page', keywords: 'contribute help suggest fix mistake error report bug feedback github', href: '/contribute/' },
  ];

  const ITEMS: CmdItem[] = [
    {
      id: 'act-booklet',
      title: 'Open Formula & Data Booklet',
      sub: 'Constants, equations, IR peaks & periodic table (Alt+B)',
      tag: 'Action',
      keywords: 'formula data booklet constants periodic table equations',
      run: () => window.dispatchEvent(new CustomEvent('arsenal-booklet')),
    },
    {
      id: 'act-maths-booklet',
      title: 'Open Maths Formulae & Statistical Tables',
      sub: 'P1–P4, FP1–FP3, M1–M3, S1–S3 formulae, normal, binomial, Poisson & χ² tables',
      tag: 'Action',
      keywords: 'maths formula book formulae statistical tables normal binomial poisson chi squared critical values pure further mechanics statistics',
      run: () => window.dispatchEvent(new CustomEvent('arsenal-booklet', { detail: 'maths' })),
    },
    {
      id: 'act-progress',
      title: 'Open Revision Progress & Backup',
      sub: `Scores across all ${TOOLS.length} labs + JSON export/import`,
      tag: 'Action',
      keywords: 'progress scores stats mastery export import backup',
      run: () => window.dispatchEvent(new CustomEvent('arsenal-progress')),
    },
    {
      id: 'act-eco',
      title: 'Switch to Eco / Battery Saver Mode',
      sub: 'Plain backgrounds, no glow, simpler 3D, 30 fps',
      tag: 'Action',
      keywords: 'eco battery performance lag smooth fast potato',
      run: () => setPreset('eco'),
    },
    {
      id: 'act-full',
      title: 'Switch to Full Graphics Mode',
      sub: 'Background glow, 3D bloom, 60 fps',
      tag: 'Action',
      keywords: 'full graphics bloom glow high quality',
      run: () => setPreset('full'),
    },
    {
      id: 'act-a11y',
      title: 'Open Accessibility Settings',
      sub: 'High contrast, text size, dyslexia font, reading guide & more',
      tag: 'Action',
      keywords: 'accessibility a11y high contrast dyslexia font spacing text size colour blind colorblind reading guide screen reader',
      run: () => setTimeout(() => window.dispatchEvent(new CustomEvent('arsenal-a11y')), 0),
    },
    {
      id: 'act-hc',
      title: 'Toggle High Contrast Theme (WCAG AAA)',
      sub: 'Switch between High Contrast and Catppuccin',
      tag: 'Action',
      keywords: 'high contrast aaa theme palette accessibility low vision',
      run: () => setTheme({ palette: getTheme().palette === 'hc' ? 'catppuccin' : 'hc' }),
    },
    {
      id: 'act-cb',
      title: 'Toggle Colour-Blind Mode',
      sub: 'Blue & orange right/wrong + Okabe–Ito chart series',
      tag: 'Action',
      keywords: 'colour blind colorblind deuteranopia protanopia okabe ito accessibility',
      run: () => setA11y({ colorBlind: !getA11y().colorBlind }),
    },
    {
      id: 'act-guide',
      title: 'Toggle Reading Guide Ruler',
      sub: 'Horizontal reading band that follows pointer and keyboard focus',
      tag: 'Action',
      keywords: 'reading guide ruler dyslexia focus line accessibility',
      run: () => setA11y({ readingGuide: !getA11y().readingGuide }),
    },
    {
      id: 'act-shortcuts',
      title: 'Keyboard Shortcuts Help (?)',
      sub: 'View navigation and lab keyboard controls',
      tag: 'Action',
      keywords: 'keyboard shortcuts help keys navigation accessibility',
      run: () => window.dispatchEvent(new CustomEvent('arsenal-shortcuts')),
    },
    {
      id: 'act-a11y-page',
      title: 'Accessibility Statement',
      sub: 'What is supported, known gaps, and how to report an issue',
      tag: 'Hub',
      keywords: 'accessibility statement wcag screen reader keyboard report',
      href: '/accessibility/',
    },
    {
      id: 'act-mode',
      title: 'Toggle Light / Dark Mode',
      sub: 'Flip between light and dark theme',
      tag: 'Action',
      keywords: 'light dark theme appearance',
      run: () => setTheme({ mode: getTheme().effective === 'dark' ? 'light' : 'dark' }),
    },
    {
      id: 'act-auto',
      title: 'Match My Device’s Light / Dark Mode',
      sub: 'Auto: follows your phone or computer’s setting',
      tag: 'Action',
      keywords: 'auto automatic system light dark theme appearance',
      run: () => setTheme({ mode: 'auto' }),
    },
    ...TOOLS.map((t) => ({
      id: `tool-${t.slug}`,
      title: t.title,
      sub: `${t.units.join(' · ')} — ${t.topics.slice(0, 3).join(', ')}`,
      tag: t.subject === 'chemistry' ? 'Chem' : t.subject === 'maths' ? 'Maths' : 'Phys',
      keywords: `lab tool simulation ${t.subject} ${t.units.join(' ')} ${t.topics.join(' ')}`,
      subject: t.subject,
      boost: 1.5,
      href: t.href,
    })),
    ...SUBTABS.map((s, i) => ({ id: `sub-${i}`, ...s })),
    ...PAGES,
    {
      id: 'act-layout',
      title: 'Switch Site Design: Classic / New (Beta)',
      sub: 'Switch between the Classic site and the redesign (Beta)',
      tag: 'Action',
      keywords: 'redesign beta new classic layout design switch version',
      run: () => setLayout(getLayout() === 'next' ? 'classic' : 'next'),
    },
  ];

  /* ---- papers, topics and resources: fetched the first time search opens ---- */
  let index = $state.raw<CmdItem[]>([]);
  let loading = $state(false);
  let failed = $state(false);
  async function loadIndex() {
    if (index.length || loading) return;
    loading = true; failed = false;
    try {
      const r = await fetch('/search.json');
      if (!r.ok) throw new Error(String(r.status));
      index = indexItems(await r.json());
    } catch { failed = true; }   // offline, say: the pages, labs and actions still work
    finally { loading = false; }
  }

  let here = $state<string>();      // the subject of the page search was opened on

  /* Before anything is typed: where a student is likely to be going. The subject they're in, or else every
     subject's papers, then the booklet and the settings people look for. Nothing here changes the site on Enter. */
  const START = ['act-booklet', 'act-progress', 'act-mode', 'act-a11y'];
  const start = $derived.by(() => {
    const ids = here
      ? [...VIEWS.map(([p]) => `view-${here}-${p || 'papers'}`), ...START, ...PAPER_SUBJECTS.filter((s) => s.id !== here).map((s) => `hub-${s.id}`)]
      : [...PAPER_SUBJECTS.flatMap((s) => [`hub-${s.id}`, `view-${s.id}-papers`]), ...START];
    return ids.map((id) => ITEMS.find((x) => x.id === id)).filter((x): x is CmdItem => !!x);
  });

  /* Words that match nothing here may still be in a question: hand them to the subject's question bank. */
  const inQuestions = $derived.by((): CmdItem | null => {
    const words = q.trim();
    const s = PAPER_SUBJECTS.find((x) => x.id === here);
    if (!s || words.length < 3) return null;
    return { id: 'bank-search', title: `Search questions for “${words}”`, sub: `${s.name} Question Bank`, tag: 'Bank', keywords: '', href: `/papers/${s.id}/bank/?q=${encodeURIComponent(words)}` };
  });
  /* And last, the AI helper, for anything that's really a question. Kernel.svelte listens for this. */
  const toKernel = $derived.by((): CmdItem | null => {
    const words = q.trim();
    return words.length < 3 ? null : { id: 'ask-kernel', title: `Ask Kernel: “${words}”`, sub: 'The AI helper, in a new chat', tag: 'AI', keywords: '',
      run: () => setTimeout(() => window.dispatchEvent(new CustomEvent('arsenal-kernel-ask', { detail: words })), 0) };
  });
  const results = $derived.by(() => {
    if (!q.trim()) return start;
    return [...rank([...ITEMS, ...index], q, here, 20), inQuestions, toKernel].filter((x): x is CmdItem => !!x);
  });

  $effect(() => { void results; sel = 0; });

  async function show() {
    if (document.documentElement.hasAttribute('data-layout-prompt')) return;
    here = PAPER_SUBJECTS.find((s) => location.pathname.split('/').includes(s.id))?.id;
    open = true;
    q = '';
    sel = 0;
    loadIndex();
    await tick();
    inputEl?.focus();
  }

  function close() { open = false; }

  function pickItem(item: CmdItem) {
    close();
    if (item.run) item.run();
    else if (item.href) {
      // a real link click, so the redesign's in-place navigation (softnav.ts) handles it like any other link
      const a = document.createElement('a');
      a.href = mapHrefToLayout(item.href, getLayout());
      document.body.append(a);
      a.click();
      a.remove();
    }
  }
  function move(to: number) {
    sel = Math.max(0, Math.min(results.length - 1, to));
    tick().then(() => document.getElementById(`cmd-${sel}`)?.scrollIntoView({ block: 'nearest' }));
  }

  function onInputKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(sel + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(sel - 1); }
    else if (e.key === 'Enter' && results[sel]) { e.preventDefault(); pickItem(results[sel]); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  }

  onMount(() => {
    const onOpen = () => show();
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        open ? close() : show();
      }
    };
    window.addEventListener('arsenal-cmd', onOpen);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('arsenal-cmd', onOpen);
      document.removeEventListener('keydown', onKey);
    };
  });
</script>

<button
  class="perf-btn tool-icon cmd-trigger"
  type="button"
  aria-label="Quick search (Ctrl+K)"
  title="Quick jump (Ctrl+K / ⌘K)"
  onclick={show}
>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </svg>
</button>

{#if open}
  <div class="modal-bg" role="presentation" onclick={close}>
    <div class="modal-box glass cmd-modal" role="dialog" aria-modal="true" aria-label="Quick search" tabindex="-1" use:focusTrap={close} onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.key === 'Escape' && close()}>
      <div class="cmd-in">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
        </svg>
        <input
          bind:this={inputEl}
          type="search"
          bind:value={q}
          onkeydown={onInputKey}
          placeholder="Jump to a lab, topic, paper, or action…"
          aria-label="Search labs, topics, papers and actions"
          role="combobox"
          aria-expanded="true"
          aria-controls="cmd-list"
          aria-activedescendant={results.length ? `cmd-${sel}` : undefined}
          autocomplete="off"
        />
        <kbd>Esc</kbd>
      </div>

      <div class="cmd-list" id="cmd-list" role="listbox" aria-label="Results">
        {#each results as item, i (item.id)}
          <button
            type="button"
            id={`cmd-${i}`}
            class="cmd-row"
            class:sel={i === sel}
            role="option"
            aria-selected={i === sel}
            onmouseenter={() => (sel = i)}
            onclick={() => pickItem(item)}
          >
            <span class="cmd-txt">
              <b>{item.title}</b>
              <small>{item.sub}</small>
            </span>
            <span class="cmd-tag tag-{item.tag.toLowerCase()}">{item.tag}</span>
          </button>
        {:else}
          <p class="db-empty">{loading ? 'Searching papers and topics…' : `No matches for “${q}”.`}</p>
        {/each}
        {#if failed}<p class="db-empty">Papers and topics couldn't load. Check your connection and open search again.</p>{/if}
      </div>

      <div class="cmd-foot">
        <span><kbd>↑</kbd><kbd>↓</kbd> navigate · <kbd>↵</kbd> open</span>
        <span><kbd>Alt+B</kbd> data booklet · <kbd>Alt+K</kbd> Kernel</span>
      </div>
    </div>
  </div>
{/if}
