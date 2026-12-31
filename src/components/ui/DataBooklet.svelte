<script lang="ts">
  /* Interactive Edexcel IAL Formula & Data Booklet modal (Alt+B or top-bar button). It holds what Pearson hands out,
     section by section in the printed order with the printed page numbers (src/data/booklet.ts), so it can stand in for
     the paper ones: the Physics list, the Chemistry Data Booklet, the Maths formula book with its tables, and the
     Periodic Table. Each section says whether it's given, and in which papers; what must be known instead comes after it.
     Exam Mode hides everything that isn't given, and with a paper chosen, everything that paper doesn't come with.
     It opens at the page's own subject, and paper if the page is about one; the 'arsenal-booklet' event can name a
     book in its detail ('phys', 'chem', 'pt', 'maths', 'bio', or 'stats' for the Maths tables).
     On a desktop it can also dock: instead of a modal over the page it rests as a side window on the right and the
     page makes room for it (<html data-booklet-docked>), so a student can keep a paper or a tool open beside it.
     Docked, it's a second window inside the frame, the same height as the page's canvas, and each scrolls on its own
     (flat.css makes the canvas the page's scroller while docked). It shares that place with Kernel, as two tabs; the
     docking itself is in lib/ui/sideWindow.svelte.ts. Its hide button tucks it away without losing its
     place (tab, search, scroll); the booklet button brings it back. The gutter between the two windows is the resize
     handle: drag it (or focus it and use the arrow keys) to resize; the width is kept.
     The choice is remembered. Docking is off on phones and tablets and in windows too narrow for two columns.
     A page can lend the panel something to read beside it: the paper page puts Biology Unit 5's scientific
     article in an element with data-booklet-article (its question number and page images), which becomes the first
     tab, "Article"; the 'arsenal-booklet' event with 'article' opens it there.
     As a pop-up it is a Dialog (ui/dialog), so on a phone it is the usual sheet: half-way up, rising while the
     filter box has focus. Docked it is its own side window, until the sidebar primitive exists (#136). */
  import { onMount, tick, untrack } from 'svelte';
  import { store } from '../../lib/util';
  import * as Dialog from './dialog';
  import * as ToggleGroup from './toggle-group';
  import { Carousel } from './carousel';
  import { CHEM_BOOKLET_URL, CHEM_INDICATORS, CHEM_VOLUME, type BookRow, type ConstantItem } from '../../data/databooklet';
  import { MATHS_BOOKLET_URL } from '../../data/mathsbooklet';
  import { BOOKS, fromAddress, givenTo, isGiven, whatYouGet, type BookId, type BookSection } from '../../data/booklet';
  import { side, startSide, sideReady, takeSide, leaveSide, lineUp, sideResize } from '../../lib/ui/sideWindow.svelte';
  import * as Sidebar from './sidebar';
  import SideTabs from './SideTabs.svelte';
  import MathsTables from './MathsTables.svelte';
  import PeriodicTable from '../blocks/booklet/PeriodicTable.svelte';
  import NmrCharts from '../blocks/booklet/NmrCharts.svelte';
  import { Badge } from './badge';
  import { Button } from './button';
  import { NativeSelect } from './native-select';
  import { Switch } from './switch';
  import { SearchField } from './input-group';
  import { copyText } from './copy-button';
  import { emptyClass } from './empty';

  type Tab = 'article' | 'pt' | BookId;
  // a page's article for this panel (see the note above), read once on mount
  let article = $state<{ q: number; pages: { src: string; w: number; h: number }[] } | null>(null);
  let bodyEl = $state<HTMLDivElement>();
  const px = (c: { w: number; h: number }) => ({ width: Math.round((c.w * 96) / 150), height: Math.round((c.h * 96) / 150) });
  let open = $state(false);
  let tab = $state<Tab>('phys');
  let q = $state('');
  let copied = $state('');
  let inputEl = $state<HTMLInputElement>();
  let docked = $state(false);
  let tucked = $state(false);   // docked and hidden: still mounted, so its place is kept
  const dockMounted = $derived(open && docked && side.can);
  const asDock = $derived(dockMounted && !tucked);
  // the side window is shared with Kernel: whichever was opened last is in front, and the other tucks itself away
  $effect(() => { const d = asDock; untrack(() => (d ? takeSide('booklet') : leaveSide('booklet'))); });
  $effect(() => { if (side.show === 'kernel' && asDock) tucked = true; });
  $effect(() => { if (asDock) return lineUp(); });
  function hide() { tucked = true; }
  // the section tabs scroll with arrows when they don't fit on one line (they don't, docked)
  function toggleDock() { docked = !docked; store.set('booklet-dock', docked); }

  /* KaTeX is loaded the first time the booklet opens; until then each formula shows its plain-text fallback. */
  type Katex = typeof import('katex').default;
  let katex = $state<Katex | null>(null);
  let katexLoading = false;
  function loadKatex() {
    if (katex || katexLoading) return;
    katexLoading = true;
    Promise.all([import('katex'), import('katex/dist/katex.min.css')])
      .then(([m]) => { katex = m.default ?? (m as unknown as Katex); })
      .catch(() => { katexLoading = false; });
  }
  const texCache = new Map<string, string>();
  function tex(src: string): string {
    let html = texCache.get(src);
    if (html === undefined && katex) {
      html = katex.renderToString(src, { displayMode: false, throwOnError: false, strict: 'ignore', output: 'htmlAndMathml' });
      texCache.set(src, html);
    }
    return html ?? '';
  }

  const TAB_NAMES: readonly [Tab, string][] = [['phys', 'Physics'], ['chem', 'Chemistry'], ['pt', 'Periodic Table'], ['maths', 'Maths'], ['bio', 'Biology']];
  const TABS = $derived<readonly [Tab, string][]>(article ? [['article', 'Article'], ...TAB_NAMES] : TAB_NAMES);

  /* ---------- what is given ---------- */

  let exam = $state(false);
  // the paper being sat, one for each subject ('' is any)
  let papers = $state<Record<BookId, string>>({ phys: '', chem: '', maths: '', bio: '' });
  const book = $derived(BOOKS[tab === 'pt' ? 'chem' : tab === 'article' ? 'bio' : tab]);
  const paper = $derived(papers[book.id]);

  /* ---------- the filter ---------- */

  /* Both sides are written the same way first, so "fe3+" finds Fe³⁺, "h2o" finds H₂O and "lambda" finds λ. */
  const GREEK: Record<string, string> = { α: 'alpha', β: 'beta', γ: 'gamma', Δ: 'delta', δ: 'delta', ε: 'epsilon', η: 'eta', θ: 'theta', λ: 'lambda', μ: 'mu', π: 'pi', ρ: 'rho', σ: 'sigma', Σ: 'sigma', Φ: 'phi', φ: 'phi', χ: 'chi', ω: 'omega' };
  const fold = (s: string) => s.normalize('NFKD').replace(/[−–]/g, '-').replace(/[’′]/g, "'").toLowerCase();
  const hayCache = new Map<string, string>();
  function hay(s: string): string {
    let h = hayCache.get(s);
    if (h === undefined) { h = `${fold(s)} ${[...new Set(s)].map((c) => GREEK[c] ?? '').join(' ')}`; hayCache.set(s, h); }
    return h;
  }
  const needle = $derived(fold(q.trim()));
  const words = $derived(needle.split(/\s+/).filter(Boolean));
  const has = (s: string) => words.every((w) => hay(s).includes(w));
  /* A wavenumber read off a spectrum finds the bonds whose range it falls in. */
  function inRange(eq: string): boolean {
    if (!/^\d{3,4}$/.test(needle)) return false;
    const v = Number(needle);
    return eq.split(' and ').some((r) => { const [hi, lo] = r.split('–').map(Number); return lo ? v <= hi && v >= lo : v === hi; });
  }

  /** A book's sections as they stand now: in Exam Mode without what isn't given, and cut down to the filter. */
  function visible(id: BookId, only?: string): BookSection[] {
    const b = BOOKS[id], p = papers[id];
    return b.sections.filter((s) => (!only || s.id === only) && (!exam || isGiven(s.given, p))).flatMap((s) => {
      const constants = s.constants?.filter((c) => (!exam || isGiven(c.given, p)) && has(`${s.title} constant ${c.name} ${c.sym} ${c.val} ${c.unit}`));
      const groups = s.groups?.map((g) => ({ ...g, rows: needle ? g.rows.filter((r) => has(`${s.tab ?? ''} ${s.title} ${g.title ?? ''} ${r.label} ${r.eq} ${r.note ?? ''}`) || (s.kind === 'ir' && inRange(r.eq))) : g.rows })).filter((g) => g.rows.length);
      if (needle && !constants?.length && !groups?.length && !(s.words && has(`${s.title} ${s.words}`))) return [];
      return [{ ...s, constants, groups }];
    });
  }
  const sections = $derived(tab === 'article' ? [] : tab === 'pt' ? visible('chem', 'c-pt') : visible(tab));
  const size = (list: BookSection[]) => list.reduce((n, s) => n + (s.constants?.length ?? 0) + (s.groups?.reduce((m, g) => m + g.rows.length, 0) ?? 0) + (s.words ? 1 : 0), 0);
  // the other books, when they have what is being looked for
  const elsewhere = $derived(needle ? TAB_NAMES.filter(([id]) => id !== tab && id !== 'pt').map(([id, name]) => ({ id: id as BookId, name, n: size(visible(id as BookId)) })).filter((x) => x.n) : []);

  /* ---------- the contents row ---------- */

  const contentsRow = $derived(tab === 'pt' ? [] : sections.filter((s) => s.tab));
  let here = $state('');       // the section at the top of the panel
  let contentsEl = $state<HTMLElement>();
  let going = '';              // the one asked for: gone to again once the typeset formulae have changed the heights
  const el = (id: string) => bodyEl?.querySelector<HTMLElement>(`[data-sec="${id}"]`);
  function look() {
    if (!bodyEl) return;
    const top = bodyEl.getBoundingClientRect().top + 20;
    let now = contentsRow[0]?.id ?? '';
    for (const s of contentsRow) { const e = el(s.id); if (e && e.getBoundingClientRect().top <= top) now = s.id; }
    // the last section may be too short to reach the top
    if (contentsRow.length && bodyEl.scrollHeight > bodyEl.clientHeight + 4 && bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 2) now = contentsRow[contentsRow.length - 1].id;
    here = now;
  }
  async function goTo(id: string) {
    going = katex ? '' : id;
    await tick();
    const e = el(id);
    if (!e || !bodyEl) return;
    bodyEl.scrollTop += e.getBoundingClientRect().top - bodyEl.getBoundingClientRect().top - 12;
    here = id;
  }
  // keep the current one in sight in its own row, without moving the panel
  $effect(() => {
    const b = here && contentsEl?.querySelector<HTMLElement>(`[data-to="${here}"]`);
    const list = b && b.parentElement;
    if (b && list) list.scrollTo({ left: b.offsetLeft - (list.clientWidth - b.offsetWidth) / 2 });
  });
  $effect(() => {
    if (!katex) return;
    untrack(() => { if (going) void goTo(going); });
  });
  // a new book, or a new filter, starts at its top
  function toTop() { going = ''; if (bodyEl) bodyEl.scrollTop = 0; here = contentsRow[0]?.id ?? ''; }
  function pickBook() { store.set('booklet-book', tab); void tick().then(toTop); }
  function open2(id: BookId) { tab = id; pickBook(); }
  function pickPaper() {
    const s = paper && book.sections.find((x) => x.code === paper && !x.learn && book.id === 'maths');
    if (s) void goTo(s.id); else if (exam) void stay();
  }
  // when sections come or go, stay at the one being read; if that one is gone, start at the top
  async function stay() {
    const was = here;
    await tick();
    if (contentsRow.findIndex((s) => s.id === was) > 0) await goTo(was); else toTop();
  }
  function setExam(on: boolean) { store.set('booklet-exam', on); void stay(); }

  /** The names other parts of the site ask for, old ones too ('stats' is a place in the Maths book). */
  const NAMES: Record<string, Tab> = { phys: 'phys', physics: 'phys', const: 'phys', chem: 'chem', chemistry: 'chem', pt: 'pt', maths: 'maths', stats: 'maths', bio: 'bio', biology: 'bio' };

  async function show(want?: Tab, section?: string) {
    if (want) tab = want;
    if (tucked && open) { tucked = false; if (section) void goTo(section); return; }
    if (!open) {
      exam = store.get('booklet-exam', exam);
      const page = fromAddress(location.pathname);
      if (page.book && page.paper) papers[page.book] = page.paper;
      if (!want && tab !== 'article') tab = page.book ?? NAMES[store.get('booklet-book', 'phys')] ?? 'phys';
      if (!section && page.paper && tab === 'maths') section = BOOKS.maths.sections.find((s) => s.code === page.paper)?.id;
    }
    /* the docked-or-pop-up choice is kept for every page, and this page may have been loaded before it last
       changed (back/forward cache, prerendered on hover, another tab): read it again on each fresh opening */
    if (!open) docked = store.get('booklet-dock', docked);   // storage blocked: keep this visit's choice
    open = true;
    loadKatex();
    // docked, the filter box takes the focus; as a pop-up the Dialog decides (the box on a wide screen, the sheet
    // itself on a phone, so no keyboard pops up before it's wanted)
    await tick();
    if (dockMounted && tab !== 'article') inputEl?.focus();
    if (section) void goTo(section); else look();
  }

  function close() { open = false; tucked = false; q = ''; }

  /* Docked, it stays open from page to page: each page has its own copy of this panel, so the last one leaves a note
     (for this tab only) and the next one opens at the same section, search and scroll position. */
  const KEEP = 'arsenal-booklet-open';
  let bodyY = 0;   // followed as it scrolls: by the time the page is swapped out, the panel itself reads 0
  interface Kept { tab: Tab; q: string; tucked: boolean; y: number; papers?: Record<BookId, string> }
  function keep() {
    try {
      if (dockMounted) sessionStorage.setItem(KEEP, JSON.stringify({ tab, q, tucked, y: bodyY, papers } satisfies Kept));
      else sessionStorage.removeItem(KEEP);
    } catch { /* no storage: it just closes with the page */ }
  }
  async function reopen() {
    let k: Kept | null = null;
    try { k = JSON.parse(sessionStorage.getItem(KEEP) ?? 'null'); } catch { /* nothing kept */ }
    if (!k || !docked || !side.can) return;
    tab = k.tab === 'article' ? (article ? 'article' : 'phys') : NAMES[k.tab] ?? 'phys';
    exam = store.get('booklet-exam', false);
    if (k.papers) papers = k.papers;
    q = k.q; tucked = k.tucked;
    open = true;
    loadKatex();
    await tick();
    if (bodyEl) bodyEl.scrollTop = k.y;
    look();
  }

  // docked, the panel itself (the resize handle drags it); as a pop-up the Dialog owns focus, Escape and the backdrop
  let boxEl = $state<HTMLDivElement>();
  const resize = sideResize(() => boxEl);

  function copyVal(c: ConstantItem) {
    void copyText(`${c.val} ${c.unit}`);
    copied = c.name;
    setTimeout(() => { if (copied === c.name) copied = ''; }, 1100);
  }

  onMount(() => {
    docked = store.get('booklet-dock', false);
    try {
      const a = document.querySelector<HTMLElement>('[data-booklet-article]')?.dataset.bookletArticle;
      if (a) { article = JSON.parse(a); tab = 'article'; }
    } catch { /* no article: the booklet as usual */ }
    startSide();
    if (!(document as { prerendering?: boolean }).prerendering) void reopen();
    else document.addEventListener('prerenderingchange', () => void reopen(), { once: true });
    sideReady('booklet');
    addEventListener('pagehide', keep);
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (d === null) {
        article = null;
        if (tab === 'article') { tab = 'phys'; if (open) close(); }
        return;
      }
      if (d && typeof d === 'object' && Array.isArray(d.pages)) {
        const changed = d.pages[0]?.src !== article?.pages[0]?.src;
        article = d;
        show('article');
        if (changed) tick().then(() => { if (bodyEl) bodyEl.scrollTop = 0; });
        return;
      }
      show(d === 'article' ? (article ? d : undefined) : NAMES[d], d === 'stats' ? 'm-tables' : undefined);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'b') { e.preventDefault(); asDock ? hide() : open && !tucked ? close() : show(); }
    };
    window.addEventListener('arsenal-booklet', onOpen);
    document.addEventListener('keydown', onKey);
    return () => {
      keep();
      removeEventListener('pagehide', keep);
      // docked, the side window is left as it is: the next page's copy opens in it again, so the page keeps its room
      window.removeEventListener('arsenal-booklet', onOpen);
      document.removeEventListener('keydown', onKey);
    };
  });
</script>

<button
  class="perf-btn tool-icon db-btn"
  type="button"
  aria-label="Formula &amp; Data Booklet (Alt+B)"
  aria-expanded={asDock || undefined}
  title="Formula & Data Booklet (Alt+B)"
  onclick={() => (asDock ? hide() : show())}
>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
  </svg>
  <!-- the redesign's bar shows this label; elsewhere it stays hidden (controls.css) -->
  <span class="db-lbl" aria-hidden="true">Formula &amp; Data booklet</span>
</button>

{#snippet line(it: BookRow)}
  <div class="bk-row">
    <dt>{#if it.ltex && katex}<span class="db-ltex">{@html tex(it.ltex)}</span>{:else}{it.label}{/if}{#if it.note}<small>{it.note}</small>{/if}</dt>
    <dd>
      {#if it.tex && katex}{#each it.tex as p}<span class="db-tp">{@html tex(`\\displaystyle ${p}`)}</span>{/each}
      {:else}<span class="bk-plain">{it.eq}</span>{/if}
    </dd>
  </div>
{/snippet}

{#snippet constant(c: ConstantItem, s: BookSection)}
  <div class="bk-row">
    <dt>{c.name}{#if c.note}<small>{c.note}</small>{/if}
      {#if !s.learn}{#if paper ? !c.given.includes(paper) : c.given.length < book.papers.length && book.id === 'phys'}<small class="bk-who">{paper ? `not in ${paper}` : givenTo(c.given, book)}</small>{/if}{/if}</dt>
    <dd><button type="button" class="bk-const" onclick={() => copyVal(c)} title="Copy the value"><i>{#if c.sym === 'Kw'}K<sub>w</sub>{:else}{c.sym}{/if}</i> = {#if copied === c.name}<b>Copied</b>{:else}<b>{c.val}</b> {c.unit}{/if}</button></dd>
  </div>
{/snippet}

{#snippet given(s: BookSection)}
  {#if isGiven(s.given, paper)}<Badge tone="good">{paper ? `Given in ${paper}` : `Given: ${givenTo(s.given, book)}`}</Badge>
  {:else}<Badge tone="warn">{s.given.length ? `Not given in ${paper}` : 'Not given'}</Badge>{/if}
{/snippet}

{#snippet dockButton()}
  {#if side.can}
    <button type="button" class="modal-x db-dock-btn" aria-pressed={docked} onclick={toggleDock}
              aria-label={docked ? 'Open as a pop-up instead' : 'Keep it open beside the page'} title={docked ? 'Pop-up' : 'Dock to the side'}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="4" width="18" height="16" rx="2.5" />{#if docked}<rect x="11" y="11" width="7" height="6" rx="1" />{:else}<path d="M14 4v16M7 10l2 2-2 2" />{/if}
              </svg>
            </button>
  {/if}
{/snippet}

{#snippet contents()}
      <div class="db-bar">
        <Carousel class="db-tabs-track" noun="sections" bare>
          <ToggleGroup.Root label="Booklet section" class="db-tabs car-list" slide={false} bind:value={tab} onValueChange={pickBook} options={TABS} />
        </Carousel>
        {#if tab !== 'article'}
          <div class="bk-tools">
            <NativeSelect size="sm" class="bk-paper" aria-label="Which paper are you sitting?" bind:value={papers[book.id]} onchange={() => void tick().then(pickPaper)}>
              <option value="">Any paper</option>
              {#each book.papers as p}<option value={p.code}>{p.name} · {p.code}</option>{/each}
            </NativeSelect>
            <Switch class="bk-exam" bind:checked={exam} onCheckedChange={setExam} title="Show only what you're given in the exam">Exam Mode</Switch>
            <SearchField size="sm" class="db-search" bind:ref={inputEl} data-autofocus bind:value={q} oninput={() => void tick().then(toTop)} placeholder={tab === 'pt' ? 'Find an element…' : tab === 'chem' ? 'Search, or type a wavenumber…' : 'Search the booklet…'} label="Search the booklet" />
          </div>
          {#if contentsRow.length > 1}
            <nav class="bk-contents" aria-label="Contents" bind:this={contentsEl}>
              <Carousel noun="sections">
                {#each contentsRow as s (s.id)}<button type="button" data-to={s.id} class:not={!isGiven(s.given, paper)} aria-current={here === s.id ? 'true' : undefined} onclick={() => goTo(s.id)}>{s.tab}</button>{/each}
              </Carousel>
            </nav>
          {/if}
        {/if}
      </div>

      <!-- svelte-ignore a11y_no_static_element_interactions (touching it only stops the panel from moving by itself) -->
      <div class="{dockMounted ? 'modal-body' : 'ui-dialog-body'} db-body" bind:this={bodyEl} onscroll={() => { if (bodyEl?.isConnected && !tucked) { bodyY = bodyEl.scrollTop; look(); } }} onpointerdown={() => (going = '')} onwheel={() => (going = '')}>
        {#if tab === 'article' && article}
          <p class="db-article-note">You get this article a few weeks before the exam. Question {article.q} points to its paragraphs.</p>
          {#each article.pages as c, i}
            <img class="crop db-article" src={c.src} {...px(c)} loading="lazy" decoding="async" alt={`Scientific article, page ${i + 1}`} />
          {/each}
        {:else}
          <p class="bk-get" class:exam>{#if exam}<b>Exam Mode.</b>{' '}{/if}{whatYouGet(book.id, paper)}{exam && book.id !== 'bio' ? ' Everything else is hidden.' : ''}</p>
          {#each sections as s (s.id)}
            <section class="bk-sec" class:learn={s.learn} data-sec={s.id}>
              <header><h4>{s.title}</h4>{@render given(s)}{#if s.page}<span class="bk-page">page {s.page}</span>{/if}</header>
              {#if s.note}<p class="db-also">{s.note}</p>{/if}
              {#if s.kind === 'periodic'}
                <PeriodicTable needle={tab === 'pt' || sections.length === 1 ? needle : ''} electronegativity={!exam || isGiven(BOOKS.chem.sections[0].given, papers.chem)} />
              {:else if s.kind === 'pauling'}
                <PeriodicTable show="en" />
              {:else if s.kind === 'nmr'}
                <NmrCharts />
              {:else if s.kind === 'indicators'}
                <div class="mt-scroll">
                  <table class="bk-table">
                    <thead><tr><th></th><th>Indicator</th><th>p<i>K</i><sub>in</sub> (298 K)</th><th>acid</th><th>pH range</th><th>alkaline</th></tr></thead>
                    <tbody>{#each CHEM_INDICATORS as r, i}<tr><td>{i + 1}</td><th>{r.name}</th><td>{r.pk}</td><td>{r.acid}</td><td>{r.range}</td><td>{r.alkaline}</td></tr>{/each}</tbody>
                  </table>
                </div>
              {:else if s.kind === 'tables'}
                <MathsTables />
              {:else}
                {#if s.kind === 'electrode'}<p class="db-also">Standard electrode potential of the aqueous system at 298 K: the e.m.f. of a cell with the hydrogen half-cell on the left.</p>{/if}
                {#if s.kind === 'ir' || s.kind === 'electrode'}<div class="bk-cols" aria-hidden="true"><span>{s.kind === 'ir' ? 'Group' : 'Right-hand electrode system'}</span><span>{s.kind === 'ir' ? 'Wavenumber range / cm⁻¹' : 'E° / V'}</span></div>{/if}
                {#if s.constants?.length}
                  <dl>{#each s.constants as c (c.name)}{@render constant(c, s)}{/each}</dl>
                  {#if s.id === 'c-const' && !needle}<p class="bk-vol">{CHEM_VOLUME}</p>{/if}
                {/if}
                {#each s.groups ?? [] as g}
                  {#if g.title}<h5 class="bk-h">{g.title}</h5>{/if}
                  <dl class:tight={s.kind !== 'rows'}>{#each g.rows as it}{@render line(it)}{/each}</dl>
                {/each}
              {/if}
            </section>
          {:else}
            {#if needle}<p class={emptyClass({ variant: 'line' })}>{exam ? 'Nothing you’re given matches that.' : `Nothing in the ${book.name} booklet matches that.`}</p>{/if}
          {/each}
          {#if elsewhere.length}
            <p class="bk-else">Also in {#each elsewhere as x}<Button size="sm" onclick={() => open2(x.id)}>{x.name} ({x.n})</Button>{/each}</p>
          {/if}
          {#if book.source && !needle}
            <p class="bk-src">Copied from Pearson’s {#if book.id === 'maths'}<a href={MATHS_BOOKLET_URL} target="_blank" rel="noopener">{book.source}</a>{:else if book.id === 'chem'}<a href={CHEM_BOOKLET_URL} target="_blank" rel="noopener">{book.source}</a> (hosted by Physics &amp; Maths Tutor){:else}{book.source}, in the back of its papers{/if}.</p>
          {/if}
        {/if}
      </div>
{/snippet}

{#if dockMounted}
  <!-- docked: a side window that is part of the page (not a dialog) -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div bind:this={boxEl} class="modal-box glass db-modal db-dock" class:db-tucked={tucked} role="complementary" aria-label="Edexcel IAL Formula and Data Booklet" onkeydown={(e) => e.key === 'Escape' && asDock && hide()}>
    {#if asDock}
      <Sidebar.Resize edge="right" label="Resize the booklet (left and right arrow keys)" dragging={side.dragging} aria-valuenow={side.w || undefined}
        onpointerdown={resize.drag} onkeydown={resize.key} />
    {/if}
    <div class="modal-head">
      {#if asDock}<SideTabs me="booklet" />{/if}
      <div class="sr-only"><h3>Formula &amp; Data Booklet</h3></div>
      <div class="db-head-r">
        {@render dockButton()}
        <button type="button" class="modal-x db-hide" aria-label="Hide the booklet (it keeps your place)" title="Hide" onclick={hide}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l6 6-6 6M13 6l6 6-6 6" /></svg>
        </button>
      </div>
    </div>
    {@render contents()}
  </div>
{/if}

<!-- as a pop-up: a Dialog (a sheet on a phone) -->
<Dialog.Root bind:open={() => open && !dockMounted, (v) => { if (!v && !dockMounted) close(); }}>
  <Dialog.Content size="lg" class="db-modal" label={tab === 'article' && article ? 'Scientific article' : 'Edexcel IAL Formula and Data Booklet'}>
    {#if tab === 'article' && article}
      <Dialog.Header eyebrow={`For question ${article.q}`} title="Scientific article" actions={dockButton} />
    {:else}
      <Dialog.Header eyebrow="Edexcel IAL Reference" title="Formula & Data Booklet" actions={dockButton} />
    {/if}
    {@render contents()}
  </Dialog.Content>
</Dialog.Root>
