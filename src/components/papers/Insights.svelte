<script lang="ts">
  /* Insights (pages/papers/[subject]/insights): patterns in one unit's past papers. Nothing is fetched until a unit
     is picked; its file (/papers/<subject>/insights/<unit>.json) holds the counts, and the statistics are worked
     out here (lib/papers/insights.ts). The link holds the unit and the view: #WPH11/repeats.
     Every chart is one hue (the subject's) with the numbers written beside it or a table under it, so nothing
     depends on telling colours apart. */
  import { onMount } from 'svelte';
  import Seg from '../ui/Seg.svelte';
  import SubTabs from '../ui/SubTabs.svelte';
  import { topicStats, seriesOf, seriesLabel, type TopicStats, type UnitInsights, type InsightCluster } from '../../lib/papers/insights';
  import type { PartKind } from '../../lib/papers/types';

  interface Unit { code: string; badge: string; title: string; papers: number }
  let { subject, units }: { subject: string; units: Unit[] } = $props();

  type View = 'topics' | 'heatmap' | 'repeats' | 'makeup';
  const VIEWS: View[] = ['topics', 'heatmap', 'repeats', 'makeup'];

  let unit = $state('');
  let view = $state<View>('topics');
  let data = $state<UnitInsights | null>(null);
  let loading = $state(false);
  let failed = $state(false);
  const cache = new Map<string, UnitInsights>();

  async function pick(code: string, v: View = view) {
    unit = code; view = v;
    history.replaceState(null, '', `#${code}${v === 'topics' ? '' : `/${v}`}`);
    if (cache.has(code)) { data = cache.get(code)!; return; }
    loading = true; failed = false; data = null;
    try {
      const r = await fetch(`/papers/${subject}/insights/${code}.json`);
      if (!r.ok) throw new Error(String(r.status));
      const d = (await r.json()) as UnitInsights;
      cache.set(code, d);
      if (unit === code) data = d;
    } catch {
      if (unit === code) failed = true;
    } finally {
      if (unit === code) loading = false;
    }
  }

  onMount(() => {
    const [code, v] = decodeURIComponent(location.hash.slice(1)).split('/');
    if (code && units.some((u) => u.code === code)) pick(code, VIEWS.includes(v as View) ? (v as View) : 'topics');
  });

  function setView(v: View) {
    view = v;
    if (unit) history.replaceState(null, '', `#${unit}${v === 'topics' ? '' : `/${v}`}`);
  }

  /* ---- shared ---- */
  const series = $derived(data ? seriesOf(data) : []);
  const stats = $derived(data ? topicStats(data) : []);
  const tested = $derived(stats.filter((s) => s.seen > 0));
  const checkedShare = $derived(data ? data.papers.reduce((n, p) => n + p.marks, 0) / Math.max(1, data.papers.reduce((n, p) => n + p.total, 0)) : 0);
  const sameClusters = $derived(data ? data.clusters.filter((c) => c.level === 'same') : []);
  const similarClusters = $derived(data ? data.clusters.filter((c) => c.level === 'similar') : []);
  const setAgain = $derived(sameClusters.reduce((n, c) => n + c.qs.length - 1, 0)
    + similarClusters.reduce((n, c) => n + c.qs.length - new Set(c.qs.map((q) => q.g)).size, 0)
    + (data?.asked ?? []).reduce((n, g) => n + g.parts.length - 1, 0));
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const fmt = (x: number) => (x >= 10 ? x.toFixed(0) : x.toFixed(1).replace(/\.0$/, ''));
  const topicHref = (id: string) => `/papers/${subject}/topics/${encodeURIComponent(id)}/`;
  const paperHref = (slug: string, n?: number) => `/papers/${subject}/${slug}/${n ? `#q${n}` : ''}`;

  /* ---- topics ---- */
  type Filter = 'all' | 'staple' | 'due' | 'never';
  type Sort = 'spec' | 'share' | 'marks' | 'since';
  let filter = $state<Filter>('all');
  let sort = $state<Sort>('spec');
  const FILTERS = [['all', 'All points'], ['staple', 'Staples', 'Staples'], ['due', 'Not seen lately', 'Lately'], ['never', 'Never set', 'Never']] as const;
  const shownStats = $derived.by(() => {
    let xs = stats.filter((s) => filter === 'all' ? s.seen > 0 || s.topic.group >= 0
      : filter === 'staple' ? s.staple : filter === 'due' ? s.due : s.seen === 0);
    if (sort === 'share') xs = [...xs].sort((a, b) => b.share - a.share || b.perPaper - a.perPaper);
    else if (sort === 'marks') xs = [...xs].sort((a, b) => b.perPaper - a.perPaper);
    else if (sort === 'since') xs = [...xs].sort((a, b) => (b.seen ? b.since : -1) - (a.seen ? a.since : -1) || b.share - a.share);
    return xs;
  });
  const counts = $derived({ staple: stats.filter((s) => s.staple).length, due: stats.filter((s) => s.due).length,
    never: stats.filter((s) => s.seen === 0).length });
  const groupName = (s: TopicStats) => s.topic.group >= 0 ? `${data!.groups[s.topic.group].id} ${data!.groups[s.topic.group].title}` : 'From another unit';
  const sinceText = (s: TopicStats) => !s.seen ? '—' : s.since === 0 ? 'last series' : `${s.since} series`;

  /* ---- heatmap ---- */
  let showUnset = $state(false);
  let hover = $state<{ t: string; p: string; m: number } | null>(null);
  const maxCell = $derived(data ? Math.max(1, ...data.topics.flatMap((t) => t.marks)) : 1);
  /* four steps of the subject's hue, by marks on the point in that paper */
  const STEPS = [[1, 2], [3, 5], [6, 9], [10, Infinity]] as const;
  const step = (m: number) => (m <= 0 ? 0 : STEPS.findIndex(([a, b]) => m >= a && m <= b) + 1);
  const heatRows = $derived.by(() => {
    if (!data) return [];
    const rows: { head?: string; s?: TopicStats }[] = [];
    let last = -2;
    for (const s of stats) {
      if (!showUnset && s.seen === 0) continue;
      if (s.topic.group !== last) { rows.push({ head: groupName(s) }); last = s.topic.group; }
      rows.push({ s });
    }
    return rows;
  });
  const years = $derived.by(() => {
    if (!data) return [] as { y: string; n: number }[];
    const out: { y: string; n: number }[] = [];
    for (const p of data.papers) {
      const y = p.series.slice(0, 4);
      if (out.length && out[out.length - 1].y === y) out[out.length - 1].n++; else out.push({ y, n: 1 });
    }
    return out;
  });

  /* ---- make-up ---- */
  const KIND_NAMES: [PartKind, string][] = [['mcq', 'Multiple choice'], ['short', 'Short answer'], ['calc', 'Calculation'],
    ['draw', 'Diagram / graph'], ['extended', 'Extended (*)']];
  interface Row { name: string; per: number[]; avg: number; share: number; lo: number; hi: number }
  function row(name: string, per: number[]): Row {
    const shares = per.map((m, i) => m / Math.max(1, data!.papers[i].marks));
    return { name, per, avg: per.reduce((a, b) => a + b, 0) / Math.max(1, per.length),
      share: shares.reduce((a, b) => a + b, 0) / Math.max(1, shares.length), lo: Math.min(...per), hi: Math.max(...per) };
  }
  const kindRows = $derived(data ? KIND_NAMES.map(([k, name]) => row(name, data!.kinds.map((x) => x[k] ?? 0))).filter((r) => r.hi > 0) : []);
  const groupRows = $derived(data ? data.groups.map((g) => row(`${g.id} ${g.title}`, g.marks)).filter((r) => r.hi > 0) : []);
  const spark = (per: number[]) => Math.max(1, ...per);

  /* ---- repeats ---- */
  function lines(c: InsightCluster) {
    if (c.level === 'same') return [c.qs];
    const by = new Map<number, typeof c.qs>();
    for (const q of c.qs) { if (!by.has(q.g!)) by.set(q.g!, []); by.get(q.g!)!.push(q); }
    return [...by.values()];
  }
</script>

<div class="ins">
  <nav class="ins-units" aria-label="Units">
    {#each units as u (u.code)}
      <button type="button" class="ins-unit" aria-pressed={unit === u.code} onclick={() => pick(u.code)} title={u.title}>
        <span class="b">{u.badge}</span><span class="c">{u.code}</span><span class="t">{u.title}</span><span class="n">{u.papers} papers</span>
      </button>
    {/each}
  </nav>

  {#if !unit}
    <div class="panel empty-state rise">
      <h3>Pick a unit</h3>
      <p>Its past papers are read when you ask: which spec points come up, which haven't lately, and which questions have been set before.</p>
    </div>
  {:else if loading}
    <div class="panel empty-state"><p>Reading {unit}'s papers…</p></div>
  {:else if failed}
    <div class="panel empty-state"><h3>Couldn't load {unit}</h3><p>Check your connection and pick the unit again.</p></div>
  {:else if data}
    <header class="panel ins-head rise">
      <p class="eyebrow">{data.unit} · {data.title}</p>
      <dl class="ins-stats">
        <div><dt>Papers</dt><dd>{data.papers.length}</dd></div>
        <div><dt>Series</dt><dd>{series.length}</dd><small>{seriesLabel(series[0])} to {seriesLabel(series[series.length - 1])}</small></div>
        <div><dt>Spec points set</dt><dd>{tested.filter((s) => s.topic.group >= 0).length}<span>/{stats.filter((s) => s.topic.group >= 0).length}</span></dd></div>
        <div><dt>Asked again</dt><dd>{setAgain}</dd></div>
      </dl>
      {#if checkedShare < 0.995}
        <p class="ins-note">These figures cover {pct(checkedShare)} of the marks: questions still being checked are left out.</p>
      {/if}
    </header>

    <SubTabs label="Views" bind:value={view} onchange={setView}
      options={[['topics', 'Topics', tested.length], ['heatmap', 'Heatmap'], ['repeats', 'Repeats', data.clusters.length + data.asked.length], ['makeup', 'Paper make-up']]} />

    {#if view === 'topics'}
      <div class="ins-bar">
        <Seg label="Show" options={FILTERS} bind:value={filter} />
        <span class="ins-count">{shownStats.length} point{shownStats.length === 1 ? '' : 's'}</span>
      </div>
      <p class="ins-help">
        {#if filter === 'staple'}Set in at least three series out of four: expect them.
        {:else if filter === 'due'}Set often, but not for longer than usual. A pattern, not a prediction: Pearson can leave a point out for as long as it likes.
        {:else if filter === 'never'}On the spec but not in any checked question yet. They can still be set.
        {:else}How often each spec point has been set. A series counts once, whichever of its papers had it.{/if}
      </p>
      <div class="ins-scroll">
        <table class="ins-table">
          <thead>
            <tr>
              <th scope="col"><button type="button" aria-pressed={sort === 'spec'} onclick={() => (sort = 'spec')}>Spec point</button></th>
              <th scope="col"><button type="button" aria-pressed={sort === 'share'} onclick={() => (sort = 'share')}>Series set in</button></th>
              <th scope="col" class="num"><button type="button" aria-pressed={sort === 'marks'} onclick={() => (sort = 'marks')}>Marks / paper</button></th>
              <th scope="col">Last set</th>
              <th scope="col"><button type="button" aria-pressed={sort === 'since'} onclick={() => (sort = 'since')}>Since then</button></th>
            </tr>
          </thead>
          <tbody>
            {#each shownStats as s (s.topic.id)}
              <tr>
                <th scope="row">
                  {#if s.seen}<a href={topicHref(s.topic.id)} title={s.topic.text}><span class="pid">{s.topic.id}</span>{s.topic.short}</a>
                  {:else}<span title={s.topic.text}><span class="pid">{s.topic.id}</span>{s.topic.short}</span>{/if}
                  {#if s.staple}<span class="flag staple">● Staple</span>{/if}
                  {#if s.due}<span class="flag due">◷ Not seen lately</span>{/if}
                  {#if s.topic.group < 0}<span class="flag other">Other unit</span>{/if}
                </th>
                <td><span class="meter" style={`--v:${s.share}`}></span><span class="mv">{s.seen}/{series.length}</span></td>
                <td class="num">{s.seen ? fmt(s.perPaper) : '—'}</td>
                <td>{s.last ? seriesLabel(s.last) : 'Never'}</td>
                <td>{sinceText(s)}{#if s.seen >= 2}<small> · usually every {fmt(s.every)}</small>{/if}</td>
              </tr>
            {:else}
              <tr><td colspan="5" class="none">Nothing here for {data.unit}.</td></tr>
            {/each}
          </tbody>
        </table>
      </div>

    {:else if view === 'heatmap'}
      <div class="ins-bar">
        <label class="ins-check"><input type="checkbox" bind:checked={showUnset} /> Show points never set</label>
        <div class="ins-legend" aria-label="Marks on the point in that paper">
          <span>Marks</span>
          {#each STEPS as [a, b], i}<span class="key"><i class="s{i + 1}"></i>{b === Infinity ? `${a}+` : `${a}–${b}`}</span>{/each}
        </div>
      </div>
      <p class="ins-read" aria-live="polite">
        {#if hover}<b>{hover.t}</b> · {hover.p} · {hover.m ? `${fmt(hover.m)} mark${hover.m === 1 ? '' : 's'}` : 'not set'}
        {:else}Point at a square to read it; click to open that paper.{/if}
      </p>
      <div class="ins-scroll heat-wrap" role="presentation" onmouseleave={() => (hover = null)}>
        <table class="heat">
          <thead>
            <tr><th></th>{#each years as y}<th colspan={y.n} class="yr">{y.y}</th>{/each}</tr>
            <tr><th></th>{#each data.papers as p}<th class="mo" title={p.label}>{p.tick}</th>{/each}</tr>
          </thead>
          <tbody>
            {#each heatRows as r}
              {#if r.head}
                <tr class="gh"><th colspan={data.papers.length + 1}>{r.head}</th></tr>
              {:else if r.s}
                {@const s = r.s}
                <tr>
                  <th scope="row"><a href={s.seen ? topicHref(s.topic.id) : undefined} title={s.topic.text}><span class="pid">{s.topic.id}</span>{s.topic.short}</a></th>
                  {#each s.topic.marks as m, i}
                    <td class="s{step(m)}" onmouseenter={() => (hover = { t: s.topic.short, p: data!.papers[i].label, m })}>
                      {#if m > 0}<a href={paperHref(data.papers[i].slug)} aria-label={`${s.topic.short}, ${data.papers[i].label}: ${fmt(m)} marks`}
                        onfocus={() => (hover = { t: s.topic.short, p: data!.papers[i].label, m })}></a>{/if}
                    </td>
                  {/each}
                </tr>
              {/if}
            {/each}
          </tbody>
        </table>
      </div>
      <p class="ins-help">A part tagged with two points counts for both. The largest square is {fmt(maxCell)} marks.</p>

    {:else if view === 'repeats'}
      {#if !data.audited}
        <p class="ins-note">{data.asked.length ? 'Questions asked again in other words are still being found for' : 'Questions asked again in other words haven\'t been looked for in'} {data.unit} yet; the word-for-word matches below are complete.</p>
      {/if}
      {#if !data.clusters.length && !data.asked.length}
        <div class="panel empty-state"><p>No question in {data.unit} has been found asked again.</p></div>
      {/if}
      {#if data.asked.length}
        <h3 class="ins-h">Asked again <span>{data.asked.length}</span></h3>
        <p class="ins-help">Parts that ask the same thing, often in other words: the same answer earns the marks. Found by reading
          every spec point's questions side by side, by an AI reader, then checked by a second; ✓ marks the groups a person has checked too.</p>
        <ul class="rep-list">
          {#each data.asked as g}
            <li class="panel rep">
              <p class="lbl"><b>{g.label}</b>{#if g.checked === 'human'}<span class="ok" title="A person checked that these ask the same thing">✓ checked</span>{/if} <span>{new Set(g.parts.map((x) => data!.papers[x.p].series)).size}×</span></p>
              <p class="seen">{#each g.parts as x}<a href={paperHref(data.papers[x.p].slug, x.n)}>{data.papers[x.p].label} · Q{x.l}<small>{x.m}m</small></a>{/each}</p>
            </li>
          {/each}
        </ul>
      {/if}
      {#if data.clusters.length}
        <p class="ins-help">Whole questions whose words match an earlier paper's, found by comparing the text of every checked {data.unit}
          question. Pearson's second papers (A) often reuse questions from a few years before. Diagrams aren't compared, so check
          the question itself.</p>
      {/if}
      {#if sameClusters.length}
        <h3 class="ins-h">Set again word for word <span>{sameClusters.length}</span></h3>
        <ul class="rep-list">
          {#each sameClusters as c}
            <li class="panel rep">
              <p class="snip">“{c.snippet}”</p>
              <p class="seen">{#each c.qs as q, i}{#if i}<span class="eq" aria-label="same as">=</span>{/if}<a href={paperHref(data.papers[q.p].slug, q.n)}>{data.papers[q.p].label} · Q{q.n}<small>{q.m}m</small></a>{/each}</p>
            </li>
          {/each}
        </ul>
      {/if}
      {#if similarClusters.length}
        <h3 class="ins-h">Built the same way <span>{similarClusters.length}</span></h3>
        <p class="ins-help">Close but not the same: usually new numbers, a changed part, or the same idea asked again.</p>
        <ul class="rep-list">
          {#each similarClusters as c}
            <li class="panel rep">
              <p class="snip">“{c.snippet}”</p>
              {#each lines(c) as line}
                <p class="seen">{#each line as q, i}{#if i}<span class="eq" aria-label="same as">=</span>{/if}<a href={paperHref(data.papers[q.p].slug, q.n)}>{data.papers[q.p].label} · Q{q.n}<small>{q.m}m</small></a>{/each}</p>
              {/each}
            </li>
          {/each}
        </ul>
      {/if}

    {:else}
      {#snippet table(caption: string, rows: Row[])}
        <div class="ins-scroll">
          <table class="ins-table mk">
            <caption>{caption}</caption>
            <thead><tr><th scope="col"></th><th scope="col">Share of the paper</th><th scope="col" class="num">Marks / paper</th><th scope="col" class="num">Range</th><th scope="col">Paper by paper</th></tr></thead>
            <tbody>
              {#each rows as r}
                <tr>
                  <th scope="row">{r.name}</th>
                  <td><span class="meter" style={`--v:${r.share}`}></span><span class="mv">{pct(r.share)}</span></td>
                  <td class="num">{fmt(r.avg)}</td>
                  <td class="num">{fmt(r.lo)}–{fmt(r.hi)}</td>
                  <td><span class="spark" aria-hidden="true">{#each r.per as m, i}<i style={`--sh:${m / spark(r.per)}`} title={`${data!.papers[i].label}: ${fmt(m)} marks`}></i>{/each}</span></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/snippet}
      <p class="ins-help">Averages over {data.papers.length} papers, as a share of each paper's checked marks. The bars on the right run oldest to newest.</p>
      {@render table('By question type', kindRows)}
      {#if groupRows.length}
        {@render table('By spec heading (a part on two headings is split between them)', groupRows)}
      {/if}
    {/if}
  {/if}
</div>

<style>
  .ins{--h:var(--hue,var(--accent))}
  .ins-units{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(230px,100%),1fr));gap:8px;margin-bottom:16px}
  .ins-unit{display:grid;grid-template-columns:auto 1fr auto;grid-template-rows:auto auto;column-gap:10px;align-items:center;text-align:left;
    padding:9px 12px;border-radius:var(--r-md);border:1px solid var(--rim);background:var(--panel);color:var(--ink);cursor:pointer;font:inherit}
  .ins-unit:hover{border-color:color-mix(in srgb,var(--h) 50%,var(--rim))}
  .ins-unit[aria-pressed="true"]{border-color:var(--h);background:color-mix(in srgb,var(--h) 12%,var(--panel))}
  .ins-unit .b{grid-row:span 2;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font:700 14px/1 var(--f-display);
    color:var(--h);background:color-mix(in srgb,var(--h) 13%,transparent)}
  .ins-unit .c{font:600 11px/1.2 var(--f-mono);letter-spacing:.06em;color:var(--muted)}
  .ins-unit .n{font:600 11px/1 var(--f-mono);color:var(--muted);grid-row:span 2}
  .ins-unit .t{font-size:13.5px;font-weight:600;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

  .ins-head{padding:16px clamp(14px,2.6vw,24px);margin-bottom:14px}
  .ins-head .eyebrow{margin:0 0 10px}
  .ins-stats{display:flex;flex-wrap:wrap;gap:10px 28px;margin:0}
  .ins-stats div{display:grid}
  .ins-stats dt{font:600 11px/1.2 var(--f-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
  .ins-stats dd{margin:2px 0 0;font:700 24px/1.1 var(--f-display)}
  .ins-stats dd span{font-size:15px;color:var(--muted)}
  .ins-stats small{font-size:12px;color:var(--muted)}
  .ins-note{margin:10px 0 0;font-size:13px;color:var(--amph)}

  .ins-bar{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;margin-bottom:8px}
  .ins-count{font:600 12px/1 var(--f-mono);color:var(--muted)}
  .ins-help{margin:0 0 12px;font-size:13.5px;color:var(--muted);max-width:80ch}
  .ins-check{display:inline-flex;gap:8px;align-items:center;font-size:13.5px;cursor:pointer}
  .ins-h{font-size:16px;margin:18px 0 8px}
  .ins-h span{font:600 12px/1 var(--f-mono);color:var(--muted);margin-left:6px}

  .ins-scroll{overflow-x:auto;max-width:100%;border-radius:var(--r-lg)}
  .ins-table{width:100%;border-collapse:collapse;font-size:13.5px;background:var(--panel)}
  .ins-table caption{text-align:left;font-weight:700;padding:12px 12px 6px;font-size:14.5px}
  .ins-table th,.ins-table td{padding:7px 10px;text-align:left;vertical-align:middle;border-top:1px solid var(--line)}
  .ins-table thead th{font:600 11px/1.2 var(--f-mono);letter-spacing:.05em;color:var(--muted);text-transform:uppercase;white-space:nowrap}
  .ins-table thead button{all:unset;cursor:pointer;color:inherit}
  .ins-table thead button[aria-pressed="true"]{color:var(--ink);text-decoration:underline;text-underline-offset:3px}
  .ins-table thead button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
  .ins-table tbody th{font-weight:600;min-width:220px}
  .ins-table tbody th a{color:inherit;text-decoration:none}
  .ins-table tbody th a:hover{color:var(--accent)}
  .ins-table td{white-space:nowrap}
  .ins-table td small{color:var(--muted)}
  .ins-table .num{text-align:right;font-variant-numeric:tabular-nums}
  .ins-table .none{text-align:center;color:var(--muted);padding:18px}
  .pid{font:600 11px/1 var(--f-mono);color:var(--muted);margin-right:7px}
  .flag{display:inline-block;margin-left:8px;font:600 10.5px/1 var(--f-mono);padding:3px 6px;border-radius:6px;white-space:nowrap;vertical-align:1px}
  .flag.staple{color:var(--ink);background:color-mix(in srgb,var(--h) 18%,transparent)}
  .flag.due{color:var(--ink);background:color-mix(in srgb,var(--amph) 22%,transparent)}
  .flag.other{color:var(--muted);background:color-mix(in srgb,var(--ink) 7%,transparent)}
  .meter{display:inline-block;width:72px;height:8px;border-radius:4px;vertical-align:middle;margin-right:8px;
    background:linear-gradient(90deg,var(--h) calc(var(--v) * 100%),color-mix(in srgb,var(--ink) 9%,transparent) 0)}
  .mv{font-variant-numeric:tabular-nums}
  .spark{display:inline-flex;align-items:flex-end;gap:2px;height:22px}
  .spark i{width:5px;height:max(2px,calc(var(--sh) * 22px));background:color-mix(in srgb,var(--h) 80%,transparent);border-radius:2px 2px 0 0}

  .ins-legend{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;font:600 11.5px/1 var(--f-mono);color:var(--muted)}
  .ins-legend .key{display:inline-flex;gap:5px;align-items:center;color:var(--ink)}
  .ins-legend i{width:14px;height:14px;border-radius:3px;display:inline-block}
  .ins-read{margin:0 0 8px;font-size:13.5px;min-height:1.5em}
  .heat{border-collapse:separate;border-spacing:2px;font-size:12px;background:var(--panel);padding:6px}
  .heat thead th{font:600 10.5px/1.1 var(--f-mono);color:var(--muted);white-space:nowrap;text-align:center;padding:2px}
  .heat thead .yr{color:var(--ink);border-bottom:1px solid var(--line)}
  .heat thead .mo{min-width:22px}
  .heat tbody th{position:sticky;left:0;z-index:1;background:var(--solid);text-align:left;font-weight:600;white-space:nowrap;padding:2px 10px 2px 4px;
    max-width:260px;overflow:hidden;text-overflow:ellipsis}
  .heat tbody th a{color:inherit;text-decoration:none}
  .heat tbody th a[href]:hover{color:var(--accent)}
  .heat .gh th{font:600 11px/1.3 var(--f-mono);letter-spacing:.04em;color:var(--muted);padding-top:10px;max-width:none}
  .heat td{width:22px;height:20px;padding:0;border-radius:4px;background:color-mix(in srgb,var(--ink) 5%,transparent)}
  .heat td a{display:block;width:100%;height:100%;border-radius:4px}
  .heat td a:focus-visible{outline:2px solid var(--ink);outline-offset:1px}
  .heat td:hover{box-shadow:0 0 0 2px var(--ink)}
  .s1{background:color-mix(in srgb,var(--h) 28%,var(--surf)) !important}
  .s2{background:color-mix(in srgb,var(--h) 52%,var(--surf)) !important}
  .s3{background:color-mix(in srgb,var(--h) 76%,var(--surf)) !important}
  .s4{background:var(--h) !important}
  .ins-legend i.s1,.ins-legend i.s2,.ins-legend i.s3,.ins-legend i.s4{border:1px solid var(--rim)}

  .rep-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
  .rep{padding:10px 14px;border-radius:var(--r-md)}
  .rep .lbl{margin:0 0 4px;font-size:14px}
  .rep .lbl .ok{color:var(--good);margin-left:8px;font:600 11.5px/1 var(--f-mono)}
  .rep .lbl span{font:600 11.5px/1 var(--f-mono);color:var(--muted);margin-left:6px}
  .rep .snip{margin:0 0 6px;font-size:13.5px;color:var(--muted);font-style:italic;overflow-wrap:anywhere}
  .rep .seen{margin:4px 0 0;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
  .rep .seen a{display:inline-flex;gap:6px;align-items:baseline;padding:4px 9px;border-radius:var(--r-sm);font-weight:600;font-size:13px;
    text-decoration:none;color:var(--ink);background:color-mix(in srgb,var(--h) 12%,transparent)}
  .rep .seen a:hover{background:color-mix(in srgb,var(--h) 24%,transparent)}
  .rep .seen small{font:600 10.5px/1 var(--f-mono);color:var(--muted)}
  .rep .eq{font:700 13px/1 var(--f-mono);color:var(--muted)}
</style>
