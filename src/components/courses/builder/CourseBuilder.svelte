<script lang="ts">
  /* The course builder (issue #11): one place where anyone can write a revision course, suggest changes to one, or
     make their own version of one, without GitHub or code.

     First the start screen: the writer's own drafts, the unit's live courses (to change or copy), a new course, or a
     draft file from another device. Then the editor: the course's title and intro, its sections and lessons (each
     with its own editor, LessonEditor.svelte), and beside them the course's problems, checked live with the same
     rules the build uses (courseRules.ts), and how much of the unit's spec it covers. Preview shows it the way
     students will see it.

     A draft saves itself in this browser as it's typed, and can be saved to a file to carry to another device
     (docs/decisions.md). Sending it for review comes in a later step; until then a writer can copy the course file. */
  import { onMount } from 'svelte';
  import { Button } from '../../ui/button';
  import { Card } from '../../ui/card';
  import { Badge } from '../../ui/badge';
  import { Icon } from '../../ui/icon';
  import { Input } from '../../ui/input';
  import { Textarea } from '../../ui/textarea';
  import { NativeSelect } from '../../ui/native-select';
  import { Collapsible } from '../../ui/collapsible';
  import { CopyButton } from '../../ui/copy-button';
  import { Progress } from '../../ui/progress';
  import { Empty } from '../../ui/empty';
  import * as ToggleGroup from '../../ui/toggle-group';
  import { toast } from '../../ui/toast';
  import { store } from '../../../lib/util';
  import type { Credit } from '../../../lib/contribute';
  import { courseProblems, slugify } from '../../../lib/papers/courseRules';
  import LessonEditor from './LessonEditor.svelte';
  import CoursePreview from './CoursePreview.svelte';
  import SendCourse from './SendCourse.svelte';
  import { TYPE_WORDS } from './words';
  import {
    blankLesson, draftFile, draftId, dropDraft, fromFile, loadDrafts, newDraft, readDraftFile, saveDraft, toFile, uid,
    type BuilderData, type Draft, type LessonType,
  } from './draft.svelte';

  let { data, subjectTitle }: { data: BuilderData; subjectTitle: string } = $props();
  const subject = $derived(data.subject);

  /* ---- the writer ---- */
  let you = $state<Credit>({ name: '', github: '' });
  let ready = $state(false);
  let drafts = $state<Draft[]>([]);
  const refresh = () => { drafts = Object.values(loadDrafts(subject)).sort((a, b) => b.updated - a.updated); };
  $effect(() => { if (ready) store.set('course-writer', { name: you.name, github: you.github ?? '' }); });

  /* ---- the start screen ---- */
  let unit = $state('');
  const unitInfo = $derived(data.units.find((u) => u.code === unit));
  const live = $derived(data.courses.filter((c) => c.unit === unit));
  let picker = $state<HTMLInputElement | null>(null);

  /* ---- the open draft ---- */
  let draft = $state<Draft | null>(null);
  let view = $state<'edit' | 'preview'>('edit');
  let opened = '';
  let saved = $state(true);
  let sending = $state(false);

  function open(d: Draft) {
    d.you = { ...you };
    draft = d;
    opened = JSON.stringify(d);
    view = 'edit';
    unit = d.unit;
    scrollTo({ top: 0 });
  }
  function close() { draft = null; refresh(); }

  function start() { open(newDraft(subject, unit, you)); }
  function edit(id: string) {
    const own = loadDrafts(subject)[`${unit}/${id}`];
    if (own) { toast('Opened the changes you already started.'); open(own); return; }
    open(fromFile(subject, unit, id, live.find((c) => c.id === id)!.file, you));
  }
  function copy(id: string) { open(fromFile(subject, unit, id, live.find((c) => c.id === id)!.file, you, true)); }

  function remove(d: Draft) {
    dropDraft(subject, d.key);
    refresh();
    toast(`Deleted “${d.title || 'Untitled course'}”.`, { action: { label: 'Undo', run: () => { saveDraft(d); refresh(); } } });
  }

  async function openFile(f: File | undefined) {
    if (!f) return;
    const got = readDraftFile(await f.text(), subject);
    if (typeof got === 'string') { toast(got); return; }
    const mine = loadDrafts(subject)[got.key];
    if (mine && mine.updated > got.updated) toast('This browser had a newer copy of that draft. Opened the file anyway; the newer copy is replaced.');
    open(got);
  }

  function saveFile() {
    if (!draft) return;
    const url = URL.createObjectURL(draftFile($state.snapshot(draft) as Draft));
    const a = document.createElement('a');
    a.href = url;
    a.download = `course-draft-${draft.unit.toLowerCase()}-${draftId(draft)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // saves itself half a second after the last change; a draft that was only opened isn't kept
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

  /* ---- sections and lessons ---- */
  function addSection() { draft!.sections.push({ uid: uid(), title: '', lessons: [] }); }
  function moveSection(i: number, by: -1 | 1) {
    const s = draft!.sections;
    [s[i], s[i + by]] = [s[i + by], s[i]];
  }
  function removeSection(i: number) {
    const gone = $state.snapshot(draft!.sections[i]);
    draft!.sections.splice(i, 1);
    toast(`Removed the section “${gone.title || 'Untitled'}”${gone.lessons.length ? ` and its ${gone.lessons.length} lessons` : ''}.`,
      { action: { label: 'Undo', run: () => draft?.sections.splice(i, 0, gone) } });
  }
  // up from a section's first lesson goes to the end of the section above; down from its last, to the next one's start
  function moveLesson(si: number, li: number, by: -1 | 1) {
    const secs = draft!.sections;
    const here = secs[si].lessons;
    if (li + by >= 0 && li + by < here.length) { [here[li], here[li + by]] = [here[li + by], here[li]]; return; }
    const to = secs[si + by];
    if (!to) return;
    const [l] = here.splice(li, 1);
    if (by < 0) to.lessons.push(l); else to.lessons.unshift(l);
  }
  function removeLesson(si: number, li: number) {
    const gone = $state.snapshot(draft!.sections[si].lessons[li]);
    if (gone.locked) {
      toast("This lesson is already live, so students' progress is kept by it. Removing it is something a maintainer decides: say why when you send your changes.");
    }
    draft!.sections[si].lessons.splice(li, 1);
    toast(`Removed “${gone.title || 'Untitled lesson'}”.`, { action: { label: 'Undo', run: () => draft?.sections[si]?.lessons.splice(li, 0, gone) } });
  }
  let adding = $state<Record<string, LessonType>>({});
  function addLesson(si: number) {
    const sec = draft!.sections[si];
    const l = blankLesson(adding[sec.uid] ?? 'resource');
    sec.lessons.push(l);
    openLessons[l.uid] = true;
  }
  let openLessons = $state<Record<string, boolean>>({});

  /* ---- checks ---- */
  const file = $derived(draft ? toFile(draft) : null);
  const siblings = $derived(new Set(live.filter((c) => c.id !== draft?.base).map((c) => c.id)));
  const id = $derived(draft ? draftId(draft) : '');
  const problems = $derived.by(() => {
    if (!draft || !file || !unitInfo) return [];
    const out = courseProblems(file, {
      unit: draft.unit, id, draft: true, siblings,
      points: new Set(unitInfo.groups.flatMap((g) => g.points.map((p) => p.id))),
      resources: new Set(data.resources.map((r) => r.id)),
      labs: new Set(data.labs.map((l) => l.slug)),
    });
    if (!draft.base && siblings.has(id)) out.unshift(`Course: ${draft.unit} already has a course called “${id}”. Give yours a different title.`);
    return out;
  });
  const allPoints = $derived(unitInfo?.groups.flatMap((g) => g.points) ?? []);
  const covered = $derived(new Set(file?.sections.flatMap((s) => s.lessons.flatMap((l) => l.points ?? [])) ?? []));
  const gaps = $derived(allPoints.filter((p) => !covered.has(p.id)));
  const minutes = $derived(file?.sections.flatMap((s) => s.lessons).reduce((n, l) => n + (l.minutes ?? 0), 0) ?? 0);

  const ago = (t: number) => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

  onMount(() => {
    const w = store.get<Partial<Credit>>('course-writer', {});
    you = { name: w.name ?? '', github: w.github ?? '' };
    refresh();
    // a course page links here as ?unit=WMA11&edit=<course> (suggest changes) or &copy=<course> (make your own version)
    const q = new URLSearchParams(location.search);
    unit = data.units.find((u) => u.code === q.get('unit')?.toUpperCase())?.code ?? data.units[0]?.code ?? '';
    const want = q.get('edit') ?? q.get('copy');
    if (want && live.some((c) => c.id === want)) { if (q.has('edit')) edit(want); else copy(want); }
    ready = true;
  });
</script>

<div class="cb-you">
  <label class="cb-f"><span>Your name</span><Input bind:value={you.name} autocomplete="name" placeholder="As you'd like to be credited" /></label>
  <label class="cb-f"><span>GitHub username (optional)</span><Input bind:value={you.github} autocomplete="off" placeholder="So the credit links to you" /></label>
</div>

{#if !draft}
  <section class="cb-sec" aria-labelledby="cb-mine">
    <h2 id="cb-mine">Your drafts</h2>
    {#if drafts.length}
      <ul class="cb-drafts">
        {#each drafts as d (d.key)}
          <Card as="li" variant="inset" class="cb-draft">
            <div class="cb-dt">
              <b>{d.title || 'Untitled course'}</b>
              <span>{d.unit} · {d.base ? 'changes to a live course' : d.from ? 'your own version' : 'new course'} · saved {ago(d.updated)}{d.sent ? ` · sent ${ago(d.sent)}` : ''}</span>
            </div>
            <div class="cb-acts">
              <Button size="sm" variant="primary" onclick={() => open(d)}>Open</Button>
              <Button size="sm" variant="danger" onclick={() => remove(d)}>Delete</Button>
            </div>
          </Card>
        {/each}
      </ul>
    {:else}
      <Empty variant="line">No drafts in this browser yet. They save themselves here as you write.</Empty>
    {/if}
    <div class="cb-acts">
      <Button onclick={() => picker?.click()}>Open a draft file</Button>
      <input bind:this={picker} type="file" accept=".json,application/json" hidden
        onchange={(e) => { openFile(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
    </div>
  </section>

  <section class="cb-sec" aria-labelledby="cb-start">
    <h2 id="cb-start">Start writing</h2>
    <label class="cb-f cb-unit"><span>Unit</span>
      <NativeSelect bind:value={unit}>
        {#each data.units as u (u.code)}<option value={u.code}>{u.code} {u.title}</option>{/each}
      </NativeSelect>
    </label>
    {#if live.length}
      <p class="cb-hint">{unit} already has {live.length === 1 ? 'a course' : `${live.length} courses`}. You can suggest changes to one, or start your own version of it.</p>
      <ul class="cb-drafts">
        {#each live as c (c.id)}
          <Card as="li" variant="inset" class="cb-draft">
            <div class="cb-dt"><b>{c.file.title}</b><span>{c.file.sections.reduce((n, s) => n + s.lessons.length, 0)} lessons{c.file.by?.length ? ` · by ${c.file.by.map((x) => x.name).join(', ')}` : ''}</span></div>
            <div class="cb-acts">
              <Button size="sm" onclick={() => edit(c.id)}>Suggest changes</Button>
              <Button size="sm" onclick={() => copy(c.id)}>Make my own version</Button>
            </div>
          </Card>
        {/each}
      </ul>
    {/if}
    <div class="cb-acts"><Button variant="primary" onclick={start}>Start a new {unit} course</Button></div>
  </section>
{:else}
  <div class="cb-bar">
    <Button size="sm" onclick={close}><Icon name="chevron-left" width="14" height="14" aria-hidden="true" /> Your drafts</Button>
    <span class="cb-saved" role="status">{saved ? 'Saved in this browser' : 'Saving…'}</span>
    <ToggleGroup.Root label="Show" bind:value={view} options={[['edit', 'Write'], ['preview', 'Preview']]} />
  </div>

  <div class="cb-grid">
    <div class="cb-main">
      {#if view === 'preview' && file}
        <CoursePreview {file} {data} unit={draft.unit} />
      {:else}
        <Card class="cb-card">
          <p class="cb-eye">{draft.unit} · {unitInfo?.title}{draft.base ? ' · changes to a live course' : ''}</p>
          <label class="cb-f"><span>Course title</span><Input bind:value={draft.title} placeholder="e.g. Pure 1 in two weeks" /></label>
          {#if !draft.base}<p class="cb-hint">Its address will end in /{draft.unit.toLowerCase()}/{id}/</p>{/if}
          <label class="cb-f"><span>Who it's for, in a sentence or two</span><Textarea bind:value={draft.intro} rows={3} placeholder="e.g. A fast run through the whole unit for the week before the exam." /></label>
          {#if draft.from}<p class="cb-hint">Based on “{live.find((c) => c.id === draft?.from)?.file.title ?? draft.from}”.</p>{/if}
        </Card>

        {#each draft.sections as sec, si (sec.uid)}
          <Card class="cb-card">
            <div class="cb-sh">
              <label class="cb-f cb-grow"><span>Section {si + 1}</span><Input bind:value={sec.title} placeholder="e.g. Algebra and functions" /></label>
              <div class="cb-acts">
                <Button size="sm" disabled={si === 0} aria-label="Move section up" onclick={() => moveSection(si, -1)}><Icon name="chevron-down" class="cb-up" width="14" height="14" aria-hidden="true" /></Button>
                <Button size="sm" disabled={si === draft.sections.length - 1} aria-label="Move section down" onclick={() => moveSection(si, 1)}><Icon name="chevron-down" width="14" height="14" aria-hidden="true" /></Button>
                <Button size="sm" variant="danger" onclick={() => removeSection(si)}>Remove</Button>
              </div>
            </div>

            {#each sec.lessons as l, li (l.uid)}
              <Collapsible variant="box" class="cb-l" bind:open={() => openLessons[l.uid] ?? false, (v) => (openLessons[l.uid] = v)}>
                {#snippet trigger()}
                  <Icon name={TYPE_WORDS[l.type].icon} width="16" height="16" aria-hidden="true" />
                  <span class="cb-lt">{l.title || 'Untitled lesson'}</span>
                  <span class="cb-lm">{TYPE_WORDS[l.type].label}{l.minutes ? ` · ${l.minutes} min` : ''}</span>
                  {#if l.source === 'ai'}<Badge tone="warn">AI</Badge>{/if}
                {/snippet}
                <div class="cb-lb">
                  <LessonEditor bind:lesson={sec.lessons[li]} groups={unitInfo?.groups ?? []} {data} unit={draft.unit} />
                  <div class="cb-acts cb-lacts">
                    <Button size="sm" disabled={si === 0 && li === 0} onclick={() => moveLesson(si, li, -1)}><Icon name="chevron-down" class="cb-up" width="14" height="14" aria-hidden="true" /> Up</Button>
                    <Button size="sm" disabled={si === draft.sections.length - 1 && li === sec.lessons.length - 1} onclick={() => moveLesson(si, li, 1)}><Icon name="chevron-down" width="14" height="14" aria-hidden="true" /> Down</Button>
                    <Button size="sm" variant="danger" onclick={() => removeLesson(si, li)}>Remove lesson</Button>
                  </div>
                </div>
              </Collapsible>
            {/each}

            <div class="cb-add">
              <NativeSelect size="sm" aria-label="Type of the new lesson" value={adding[sec.uid] ?? 'resource'}
                onchange={(e) => (adding[sec.uid] = e.currentTarget.value as LessonType)}>
                {#each Object.entries(TYPE_WORDS) as [t, w] (t)}<option value={t}>{w.label}</option>{/each}
              </NativeSelect>
              <Button size="sm" onclick={() => addLesson(si)}><Icon name="plus" width="14" height="14" aria-hidden="true" /> Add lesson</Button>
            </div>
          </Card>
        {/each}
        <div class="cb-acts"><Button onclick={addSection}><Icon name="plus" width="14" height="14" aria-hidden="true" /> Add a section</Button></div>
      {/if}
    </div>

    <aside class="cb-side" aria-label="Checks">
      <Card class="cb-card">
        <h2 class="cb-h">{problems.length ? `${problems.length} thing${problems.length === 1 ? '' : 's'} to fix` : 'Ready to send'}</h2>
        {#if problems.length}
          <ul class="cb-probs">{#each problems as p, i (i)}<li>{p}</li>{/each}</ul>
        {:else}
          <p class="cb-hint">It keeps every rule a course needs.</p>
        {/if}
      </Card>
      <Card class="cb-card">
        <h2 class="cb-h">Covers {covered.size > 0 ? allPoints.length - gaps.length : 0} of {allPoints.length} spec points</h2>
        <Progress value={allPoints.length ? (allPoints.length - gaps.length) / allPoints.length : 0} label="Spec points covered" />
        <p class="cb-hint">{file?.sections.reduce((n, s) => n + s.lessons.length, 0) ?? 0} lessons{minutes ? ` · about ${minutes} minutes` : ''}</p>
        {#if gaps.length && gaps.length < allPoints.length}
          <Collapsible title={`Not covered yet (${gaps.length})`}>
            <ul class="cb-gaps">{#each gaps as p (p.id)}<li><span>{p.id}</span> {p.short}</li>{/each}</ul>
          </Collapsible>
        {/if}
      </Card>
      <Card class="cb-card">
        <h2 class="cb-h">Keep it</h2>
        <p class="cb-hint">It saves itself in this browser. To carry it to another device, save it to a file and open it there.</p>
        <div class="cb-acts">
          <Button size="sm" onclick={saveFile}>Save to a file</Button>
          <CopyButton look="default" size="sm" label="Copy the course file" text={() => JSON.stringify(file, null, 1)} />
        </div>
      </Card>
      <Card class="cb-card">
        <h2 class="cb-h">Send it</h2>
        <p class="cb-hint">{draft.sent ? `Sent for review ${ago(draft.sent)}. Changes since then can be sent too.`
          : 'A maintainer checks it before it goes on the site. Only what you changed is sent.'}</p>
        <div class="cb-acts">
          <Button variant="primary" disabled={problems.length > 0} onclick={() => (sending = true)}>Send for review</Button>
        </div>
        {#if problems.length}<p class="cb-hint">Fix the things in the list first.</p>{/if}
      </Card>
    </aside>
  </div>
{/if}

{#if draft}
  <SendCourse bind:open={sending} {draft} base={live.find((c) => c.id === (draft?.base ?? draft?.from))?.file} {subjectTitle}
    onsent={() => { if (draft) draft.sent = Date.now(); }} />
{/if}

<p class="cb-foot">Writing for {subjectTitle}. Questions you write go to students only after a maintainer has checked them.</p>

<style>
  .cb-you{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(260px,100%),1fr));gap:10px;margin-bottom:22px}
  .cb-f{display:flex;flex-direction:column;gap:6px;min-width:0}
  .cb-f>span{font-size:13px;font-weight:600}
  .cb-sec{display:flex;flex-direction:column;gap:12px;margin-bottom:28px}
  .cb-sec h2{margin:0;font-size:18px}
  .cb-unit{max-width:420px}
  .cb-hint{margin:0;font-size:13px;line-height:1.45;color:var(--muted);overflow-wrap:anywhere}
  .cb-drafts{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none}
  .cb-drafts :global(.cb-draft){display:flex;flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:12px 14px;text-align:left}
  .cb-dt{display:flex;flex-direction:column;gap:2px;min-width:0}
  .cb-dt span{font-size:12.5px;color:var(--muted)}
  .cb-acts{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
  .cb-bar{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;padding:8px 10px;
    border:1px solid var(--hair);border-radius:var(--r-lg);background:var(--card)}
  .cb-saved{flex:1;font-size:12.5px;color:var(--muted)}
  .cb-grid{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:18px;align-items:start}
  .cb-main{display:flex;flex-direction:column;gap:14px;min-width:0}
  .cb-side{position:sticky;top:76px;display:flex;flex-direction:column;gap:12px}
  :global(.cb-card){display:flex;flex-direction:column;gap:12px;padding:16px}
  .cb-eye{margin:0;font:600 11px/1.3 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
  .cb-sh{display:flex;align-items:end;flex-wrap:wrap;gap:10px}
  .cb-grow{flex:1;min-width:200px}
  :global(.cb-up){transform:rotate(180deg)}
  .cb-lt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .cb-lm{font:500 12px/1.3 var(--f-mono);color:var(--muted)}
  :global(.cb-l)>:global(summary){gap:8px}
  .cb-lb{display:flex;flex-direction:column;gap:14px;padding:14px}
  .cb-lacts{padding-top:10px;border-top:1px solid var(--hair)}
  .cb-add{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
  .cb-add :global(select){width:auto}
  .cb-h{margin:0;font-size:15px}
  .cb-probs{display:flex;flex-direction:column;gap:6px;margin:0;padding-left:18px;font-size:13px;line-height:1.45;max-height:50vh;overflow-y:auto}
  .cb-gaps{display:flex;flex-direction:column;gap:4px;margin:6px 0 0;padding:0;list-style:none;font-size:13px;max-height:40vh;overflow-y:auto}
  .cb-gaps span{font:600 11.5px/1 var(--f-mono);color:var(--muted)}
  .cb-foot{margin:28px 0 0;font-size:12.5px;color:var(--muted)}
  @media (max-width:900px){
    .cb-grid{grid-template-columns:minmax(0,1fr)}
    .cb-side{position:static}
  }
</style>
