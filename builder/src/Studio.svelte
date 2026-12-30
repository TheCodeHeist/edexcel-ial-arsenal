<script lang="ts">
  /* The course studio (issue #11), laid out like a content manager: a menu on the left (Courses, Videos and notes,
     Settings), and the page it opens beside it. Courses lists every course on the site and every draft in this
     browser, with where each one stands; a course opens as an entry with its details, its contents, and a Publish
     panel to save it or send it for review.

     The address keeps the place (#/courses, #/course/<draft>/<lesson>), so Back works and a reload stays put. The
     lesson editor, rules and posts are shared with the site (src/components/courses/builder/): a draft saves
     itself in this browser, can be saved to a file, and is sent with only what changed. */
  import { onMount } from 'svelte';
  import { Icon } from '../../src/components/ui/icon';
  import { toast } from '../../src/components/ui/toast';
  import { store } from '../../src/lib/util';
  import { initTheme } from '../../src/lib/theme';
  import { SITE, type Credit } from '../../src/lib/contribute';
  import { fromFile, loadDrafts, newDraft, readDraftFile, saveDraft, dropDraft, type BuilderData, type Draft } from '../../src/components/courses/builder/draft.svelte';
  import CourseList from './CourseList.svelte';
  import CourseEntry from './CourseEntry.svelte';
  import Library from './Library.svelte';
  import Settings from './Settings.svelte';

  let { data, subjectTitle }: { data: BuilderData; subjectTitle: string } = $props();
  const subject = $derived(data.subject);

  /* ---- the writer, and their drafts in this browser ---- */
  let you = $state<Credit>({ name: '', github: '' });
  let ready = $state(false);
  let drafts = $state<Draft[]>([]);
  const refresh = () => { drafts = Object.values(loadDrafts(subject)).sort((a, b) => b.updated - a.updated); };
  $effect(() => { if (ready) store.set('course-writer', { name: you.name, github: you.github ?? '' }); });

  /* ---- where we are: the address after # ---- */
  type Route = { page: 'courses' | 'library' | 'settings' } | { page: 'course'; key: string; lesson?: string };
  let route = $state<Route>({ page: 'courses' });
  function read(): Route {
    const [page, key, lesson] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    if (page === 'course' && key) return { page, key, lesson: lesson || undefined };
    return { page: page === 'library' || page === 'settings' ? page : 'courses' };
  }
  function go(to: Route, replace = false) {
    const hash = to.page === 'course' ? `#/course/${encodeURIComponent(to.key)}${to.lesson ? `/${encodeURIComponent(to.lesson)}` : ''}` : `#/${to.page}`;
    if (replace) history.replaceState(null, '', hash); else history.pushState(null, '', hash);
    route = to;
    follow();
  }

  /* ---- the open course ---- */
  let draft = $state<Draft | null>(null);
  let opened = '';
  let saved = $state(true);
  /** opens what the address names, if it isn't open already; a draft that's gone goes back to the list */
  function follow() {
    if (route.page !== 'course') { if (draft) refresh(); draft = null; return; }
    if (draft?.key === route.key) return;
    const d = loadDrafts(subject)[route.key] ?? (pending?.key === route.key ? pending : null);
    pending = null;
    if (!d) { toast("That draft isn't in this browser."); go({ page: 'courses' }, true); return; }
    d.you = { ...you };
    draft = d;
    opened = JSON.stringify(d);
  }
  // a course just started or copied isn't saved until it's changed, so it's held here while it opens
  let pending: Draft | null = null;
  function open(d: Draft) { pending = d; go({ page: 'course', key: d.key }); }

  function start(unit: string) { open(newDraft(subject, unit, you)); }
  function edit(unit: string, id: string) {
    const own = loadDrafts(subject)[`${unit}/${id}`];
    if (own) { open(own); return; }
    open(fromFile(subject, unit, id, data.courses.find((c) => c.unit === unit && c.id === id)!.file, you));
  }
  const copy = (unit: string, id: string) => open(fromFile(subject, unit, id, data.courses.find((c) => c.unit === unit && c.id === id)!.file, you, true));
  function remove(d: Draft) {
    dropDraft(subject, d.key);
    refresh();
    toast(`Deleted “${d.title || 'Untitled course'}”.`, { action: { label: 'Undo', run: () => { saveDraft(d); refresh(); } } });
  }
  async function openFile(f: File) {
    const got = readDraftFile(await f.text(), subject);
    if (typeof got === 'string') { toast(got); return; }
    saveDraft(got);
    refresh();
    open(got);
  }

  // saves itself half a second after the last change; a course that was only opened isn't kept
  $effect(() => {
    if (!draft) return;
    const now = JSON.stringify(draft);
    if (now === opened) return;
    saved = false;
    const d = $state.snapshot(draft) as Draft;
    const t = setTimeout(() => { saveDraft(d); saved = true; }, 500);
    return () => clearTimeout(t);
  });
  $effect(() => { if (draft) draft.you = { ...you }; });

  const NAV = [
    { page: 'courses', label: 'Courses', icon: 'notebook' },
    { page: 'library', label: 'Videos and notes', icon: 'play' },
    { page: 'settings', label: 'Settings', icon: 'sliders' },
  ] as const;
  const here = $derived(route.page === 'course' ? 'courses' : route.page);

  onMount(() => {
    initTheme();
    const w = store.get<Partial<Credit>>('course-writer', {});
    you = { name: w.name ?? '', github: w.github ?? '' };
    refresh();
    // the site's courses link here as ?unit=WMA11&edit=<course> (suggest changes) or &copy=<course> (your own version),
    // and a unit with no course yet as ?unit=WPH11 alone ("Build the first course"), which starts one for that unit
    const q = new URLSearchParams(location.search);
    const unit = q.get('unit')?.toUpperCase() ?? '', want = q.get('edit') ?? q.get('copy');
    route = read();
    if (want && data.courses.some((c) => c.unit === unit && c.id === want)) {
      history.replaceState(null, '', location.pathname);
      if (q.has('edit')) edit(unit, want); else copy(unit, want);
    } else if (!want && data.units.some((u) => u.code === unit)) {
      history.replaceState(null, '', location.pathname);
      start(unit);
    } else follow();
    addEventListener('popstate', () => { route = read(); follow(); });
    ready = true;
  });
</script>

<!-- in a course, the menu shrinks to its icons, to make room for the Layers panel -->
<div class={['cms', route.page === 'course' && draft && 'rail']}>
  <nav class="cms-nav" aria-label="Course Studio">
    <a class="cms-brand" href="/" title="Course Studio"><b>Course Studio</b><i aria-hidden="true">CS</i><span>{subjectTitle}</span></a>
    <ul>
      {#each NAV as n (n.page)}
        <li><a href={`#/${n.page}`} aria-current={here === n.page ? 'page' : undefined}
          onclick={(e) => { e.preventDefault(); go({ page: n.page }); }} title={n.label}>
          <Icon name={n.icon} width="16" height="16" aria-hidden="true" /> <span class="cms-l">{n.label}</span>
        </a></li>
      {/each}
    </ul>
    <div class="cms-end">
      <a class="cms-site" href={`${SITE}/${subject}/courses/`}>Back to the site</a>
    </div>
  </nav>

  <div class="cms-page">
    {#if !ready}
      <p class="cms-wait">Opening…</p>
    {:else if route.page === 'course' && draft}
      <CourseEntry bind:draft {data} {subjectTitle} {saved} lesson={route.lesson}
        onlesson={(uid) => go({ page: 'course', key: draft!.key, lesson: uid })}
        oncourse={() => go({ page: 'course', key: draft!.key })}
        onback={() => go({ page: 'courses' })} />
    {:else if route.page === 'library'}
      <Library {data} />
    {:else if route.page === 'settings'}
      <Settings bind:you onfile={openFile} />
    {:else}
      <CourseList {data} {drafts} onopen={open} onstart={start} onedit={edit} oncopy={copy} onremove={remove} />
    {/if}
  </div>
</div>

<style>
  /* the menu sits on the frame, and the page is the canvas floating in it, as on the site (flat.css) */
  .cms{position:relative;z-index:1;display:grid;grid-template-columns:220px minmax(0,1fr);height:100dvh}
  .cms-nav{display:flex;flex-direction:column;gap:18px;padding:calc(var(--gap) + 12px) 12px 16px;overflow-y:auto}
  .cms-brand{display:flex;flex-direction:column;line-height:1.2;padding:0 8px;color:var(--ink);text-decoration:none}
  .cms-brand b{font-family:var(--f-display);font-size:19px}
  .cms-brand span{font:600 10.5px/1.4 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
  .cms-brand:focus-visible,.cms-nav li a:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:var(--r-sm)}
  .cms-nav ul{display:flex;flex-direction:column;gap:2px;margin:0;padding:0;list-style:none}
  .cms-nav li a{display:flex;align-items:center;gap:9px;padding:8px 10px;border-radius:var(--r-md);color:var(--ink);font-size:14px;font-weight:500;text-decoration:none}
  .cms-nav li a:hover{background:var(--card-hover)}
  .cms-nav li a[aria-current]{background:var(--accent-soft);font-weight:600}
  .cms-end{margin-top:auto;display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:0 4px}
  .cms-site{font-size:13px;color:var(--ink)}
  .cms-page{overflow-y:auto;min-width:0;margin:var(--gap) var(--gap) var(--gap) 0;background:var(--canvas);border:1px solid var(--hair);border-radius:var(--r-canvas)}
  .cms-brand i{display:none;font:700 15px/1 var(--f-display);font-style:normal}
  @media (min-width:761px){
    :root:not([data-surface="phone"]) .cms.rail{grid-template-columns:60px minmax(0,1fr)}
    .rail .cms-nav{padding:16px 8px;align-items:center}
    .rail .cms-brand{padding:6px 0}
    .rail .cms-brand b,.rail .cms-brand span,.rail .cms-end{display:none}
    .rail .cms-brand i{display:block}
    .rail .cms-nav li a{justify-content:center;padding:10px}
    .rail .cms-l{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  }
  .cms-wait{margin:20vh auto;text-align:center;color:var(--muted)}

  /* a phone or a narrow window: the menu becomes a bar along the top, and the page scrolls as usual */
  @media (max-width:760px){
    .cms{display:flex;flex-direction:column;height:auto;min-height:100dvh}
    .cms-nav{flex-direction:row;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:10px 12px}
    .cms-brand span{display:none}
    .cms-nav ul{flex-direction:row;flex-wrap:wrap;gap:4px;order:3;width:100%}
    .cms-end{margin:0 0 0 auto;flex-direction:row;align-items:center}
    .cms-site{display:none}
    .cms-page{overflow:visible;flex:1;margin:0;border-width:1px 0 0;border-radius:0}
  }
  :root[data-surface="phone"] .cms{display:flex;flex-direction:column;height:auto;min-height:100dvh}
</style>
