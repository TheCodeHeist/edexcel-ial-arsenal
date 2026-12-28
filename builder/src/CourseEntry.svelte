<script lang="ts">
  /* One course, opened in the studio as an entry: the Layers panel on the left (the whole course as a tree, down to
     each lesson's blocks); a breadcrumb and status at the top; its details and its contents (sections, each a list
     of lessons) in the middle; and a Publish panel on the right with where it stands, what
     still needs fixing, how much of the spec it covers, and Save to a file and Send for review. A lesson opens as its
     own page under the course (#/course/<draft>/<lesson>), its blocks one after another, with how it looks to
     students in the panel.

     Problems are the build's own rules (courseRules.ts), each linked to what it's about. Lesson ids from a live
     course never change here, because students' progress is kept by them. */
  import { Button } from '../../src/components/ui/button';
  import { Card } from '../../src/components/ui/card';
  import { Badge } from '../../src/components/ui/badge';
  import { Icon } from '../../src/components/ui/icon';
  import { Input } from '../../src/components/ui/input';
  import { Textarea } from '../../src/components/ui/textarea';
  import { NativeSelect } from '../../src/components/ui/native-select';
  import { Progress } from '../../src/components/ui/progress';
  import { Collapsible } from '../../src/components/ui/collapsible';
  import * as ToggleGroup from '../../src/components/ui/toggle-group';
  import { toast } from '../../src/components/ui/toast';
  import { courseProblems, lessonKind, type BlockType, type CourseFile } from '../../src/lib/papers/courseRules';
  import Layers from './Layers.svelte';
  import LessonEditor from '../../src/components/courses/builder/LessonEditor.svelte';
  import CoursePreview from '../../src/components/courses/builder/CoursePreview.svelte';
  import SendCourse from '../../src/components/courses/builder/SendCourse.svelte';
  import { BLOCK_WORDS, LESSON_WORDS } from '../../src/components/courses/builder/words';
  import { blankLesson, draftFile, draftId, lessonId, toFile, uid, type BuilderData, type Draft } from '../../src/components/courses/builder/draft.svelte';

  let { draft = $bindable(), data, subjectTitle, saved, lesson, onlesson, oncourse, onback }: {
    draft: Draft;
    data: BuilderData;
    subjectTitle: string;
    saved: boolean;
    /** the lesson open as its own page, by its uid */
    lesson?: string;
    onlesson: (uid: string) => void;
    oncourse: () => void;
    onback: () => void;
  } = $props();

  const unitInfo = $derived(data.units.find((u) => u.code === draft.unit));
  const live = $derived(data.courses.filter((c) => c.unit === draft.unit));
  const base = $derived(live.find((c) => c.id === (draft.base ?? draft.from))?.file);
  let view = $state<'edit' | 'preview'>('edit');
  let sending = $state(false);

  const at = $derived.by(() => {
    for (const [si, s] of draft.sections.entries()) {
      const li = s.lessons.findIndex((l) => l.uid === lesson);
      if (li >= 0) return { si, li };
    }
    return null;
  });

  /* ---- sections and lessons ---- */
  function addSection() { draft.sections.push({ uid: uid(), title: '', lessons: [] }); }
  function moveSection(i: number, by: -1 | 1) { const s = draft.sections; [s[i], s[i + by]] = [s[i + by], s[i]]; }
  function removeSection(i: number) {
    const gone = $state.snapshot(draft.sections[i]);
    draft.sections.splice(i, 1);
    toast(`Removed the section “${gone.title || 'Untitled'}”${gone.lessons.length ? ` and its ${gone.lessons.length} lessons` : ''}.`,
      { action: { label: 'Undo', run: () => draft.sections.splice(i, 0, gone) } });
  }
  let adding = $state<Record<string, BlockType>>({});
  function addLesson(si: number) {
    const l = blankLesson(adding[draft.sections[si].uid] ?? 'text');
    draft.sections[si].lessons.push(l);
    onlesson(l.uid);
  }
  // up from a section's first lesson goes to the end of the section above; down from its last, to the next one's start
  function moveLesson(si: number, li: number, by: -1 | 1) {
    const secs = draft.sections, here = secs[si].lessons;
    if (li + by >= 0 && li + by < here.length) { [here[li], here[li + by]] = [here[li + by], here[li]]; return; }
    const to = secs[si + by];
    if (!to) return;
    const [l] = here.splice(li, 1);
    if (by < 0) to.lessons.push(l); else to.lessons.unshift(l);
  }
  function removeLesson(si: number, li: number) {
    const gone = $state.snapshot(draft.sections[si].lessons[li]);
    draft.sections[si].lessons.splice(li, 1);
    oncourse();
    toast(`Removed “${gone.title || 'Untitled lesson'}”.${gone.locked ? ' It was live: say why when you send.' : ''}`,
      { action: { label: 'Undo', run: () => draft.sections[si]?.lessons.splice(li, 0, gone) } });
  }

  /* ---- checks ---- */
  const file = $derived(toFile(draft));
  const siblings = $derived(new Set(live.filter((c) => c.id !== draft.base).map((c) => c.id)));
  const id = $derived(draftId(draft));
  const context = $derived({
    unit: draft.unit, id, draft: true, siblings,
    points: new Set(unitInfo?.groups.flatMap((g) => g.points.map((p) => p.id)) ?? []),
    resources: new Set(data.resources.map((r) => r.id)),
    labs: new Set(data.labs.map((l) => l.slug)),
    papers: new Set(data.papers.filter((p) => p.unit === draft.unit).map((p) => p.id)),
  });
  type Problem = { text: string; lesson?: string; block?: string };
  const problems = $derived.by((): Problem[] => {
    const out: Problem[] = [];
    if (!draft.base && siblings.has(id)) out.push({ text: `${draft.unit} already has a course called “${id}”. Give yours a different title.` });
    for (const p of courseProblems(file, context)) if (!p.startsWith('Lesson ')) out.push({ text: p });
    // each lesson checked on its own, so its problems link to it
    draft.sections.forEach((s, si) => s.lessons.forEach((l, li) => {
      const one: CourseFile = { title: 'x', sections: [{ title: 'x', lessons: [file.sections[si].lessons[li]] }] };
      for (const p of courseProblems(one, { ...context, id: 'x' })) {
        if (!p.startsWith('Lesson ')) continue;
        const n = /, block (\d+)/.exec(p);
        out.push({ text: p, lesson: l.uid, block: n ? l.blocks[Number(n[1]) - 1]?.uid : undefined });
      }
    }));
    return out;
  });
  const hurt = $derived(new Set(problems.flatMap((p) => [p.lesson, p.block].filter((x): x is string => !!x))));
  let focus = $state<string>();
  function pick(at: { lesson?: string; block?: string }) {
    if (!at.lesson) { oncourse(); return; }
    if (at.lesson !== lesson) onlesson(at.lesson);
    focus = undefined;
    if (at.block) queueMicrotask(() => (focus = at.block));
  }
  const allPoints = $derived(unitInfo?.groups.flatMap((g) => g.points) ?? []);
  const covered = $derived(new Set(file.sections.flatMap((s) => s.lessons.flatMap((l) => [...(l.points ?? []), ...l.blocks.flatMap((b) => (b.type === 'practice' ? b.points : []))]))));
  const gaps = $derived(allPoints.filter((p) => !covered.has(p.id)));
  const count = $derived(file.sections.reduce((n, s) => n + s.lessons.length, 0));
  const minutes = $derived(file.sections.flatMap((s) => s.lessons).reduce((n, l) => n + (l.minutes ?? 0), 0));

  const status = $derived(draft.sent ? 'Sent' : draft.base ? 'Changes in progress' : 'Draft');
  const ago = (t: number) => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

  function saveFile() {
    const url = URL.createObjectURL(draftFile($state.snapshot(draft) as Draft));
    const a = document.createElement('a');
    a.href = url;
    a.download = `course-draft-${draft.unit.toLowerCase()}-${id}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
</script>

<div class="ce">
  <header class="ce-head">
    <nav class="ce-crumbs" aria-label="Where you are">
      <button type="button" onclick={onback}>Courses</button><span aria-hidden="true">/</span>
      <span>{draft.unit}</span><span aria-hidden="true">/</span>
      {#if at}
        <button type="button" onclick={oncourse}>{draft.title || 'Untitled course'}</button><span aria-hidden="true">/</span>
        <span aria-current="page">{draft.sections[at.si].lessons[at.li].title || 'Untitled lesson'}</span>
      {:else}
        <span aria-current="page">{draft.title || 'Untitled course'}</span>
      {/if}
    </nav>
    <div class="ce-title">
      <h1>{at ? draft.sections[at.si].lessons[at.li].title || 'Untitled lesson' : draft.title || 'Untitled course'}</h1>
      <Badge tone={draft.sent ? 'warn' : draft.base ? 'accent' : 'neutral'}>{status}</Badge>
      {#if !at}<ToggleGroup.Root label="Show" bind:value={view} options={[['edit', 'Edit'], ['preview', 'Preview']]} class="ce-view" />{/if}
    </div>
  </header>

  <div class="ce-grid">
    <aside class="ce-layers"><Layers bind:draft {lesson} block={focus} {hurt} onpick={pick} /></aside>
    <main class="ce-main">
      {#if at}
        {@const l = draft.sections[at.si].lessons[at.li]}
        <Card class="ce-card">
          <p class="ce-eye">Section {at.si + 1}: {draft.sections[at.si].title || 'Untitled'} · lesson {at.li + 1} · id {l.locked ? l.id : lessonId(draft, l)}</p>
          {#key l.uid}
            <LessonEditor bind:lesson={draft.sections[at.si].lessons[at.li]} groups={unitInfo?.groups ?? []} {data} unit={draft.unit}
              problems={hurt} bind:focus />
          {/key}
        </Card>
        <div class="ce-acts">
          <Button onclick={oncourse}><Icon name="chevron-left" width="14" height="14" aria-hidden="true" /> Back to the course</Button>
          <Button size="sm" disabled={at.si === 0 && at.li === 0} onclick={() => moveLesson(at.si, at.li, -1)}>Move up</Button>
          <Button size="sm" disabled={at.si === draft.sections.length - 1 && at.li === draft.sections[at.si].lessons.length - 1} onclick={() => moveLesson(at.si, at.li, 1)}>Move down</Button>
          <Button size="sm" variant="danger" onclick={() => removeLesson(at.si, at.li)}>Remove lesson</Button>
        </div>
      {:else if view === 'preview'}
        <Card class="ce-card"><CoursePreview {file} {data} unit={draft.unit} /></Card>
      {:else}
        <Card class="ce-card">
          <h2>Details</h2>
          <label class="ce-f"><span>Title</span><Input bind:value={draft.title} placeholder="e.g. Pure 1 in two weeks" /></label>
          <label class="ce-f"><span>Who it's for, in a sentence or two</span><Textarea bind:value={draft.intro} rows={3} placeholder="e.g. A fast run through the whole unit for the week before the exam." /></label>
          <p class="ce-hint">{draft.unit} · {unitInfo?.title}{draft.base ? '' : ` · its address will end in /${draft.unit.toLowerCase()}/${id}/`}{draft.from ? ` · based on “${live.find((c) => c.id === draft.from)?.file.title ?? draft.from}”` : ''}</p>
        </Card>

        <Card class="ce-card">
          <div class="ce-row"><h2>Content</h2><span class="ce-hint">{draft.sections.length} sections · {count} lessons{minutes ? ` · about ${minutes} minutes` : ''}</span></div>
          {#each draft.sections as sec, si (sec.uid)}
            <section class="ce-sec" aria-label={`Section ${si + 1}`}>
              <div class="ce-sh">
                <span class="ce-n">{si + 1}</span>
                <Input bind:value={sec.title} placeholder="Section title, e.g. Algebra and functions" aria-label={`Title of section ${si + 1}`} />
                <Button size="sm" disabled={si === 0} aria-label="Move section up" onclick={() => moveSection(si, -1)}><Icon name="chevron-down" class="ce-up" width="14" height="14" aria-hidden="true" /></Button>
                <Button size="sm" disabled={si === draft.sections.length - 1} aria-label="Move section down" onclick={() => moveSection(si, 1)}><Icon name="chevron-down" width="14" height="14" aria-hidden="true" /></Button>
                <Button size="sm" variant="danger" onclick={() => removeSection(si)}>Remove</Button>
              </div>
              <ul class="ce-lessons">
                {#each sec.lessons as l, li (l.uid)}
                  {@const w = LESSON_WORDS[lessonKind(file.sections[si]?.lessons[li]?.blocks ?? [])]}
                  <li>
                    <button type="button" class="ce-lesson" onclick={() => onlesson(l.uid)}>
                      <Icon name={w.icon} width="15" height="15" aria-hidden="true" />
                      <span class="ce-lt">{l.title || 'Untitled lesson'}</span>
                      {#if hurt.has(l.uid)}<span class="ce-dot" title="Needs fixing"></span><span class="sr">needs fixing</span>{/if}
                      {#if l.source === 'ai'}<Badge tone="warn">AI</Badge>{/if}
                      <span class="ce-lm">{w.label} · {l.blocks.length} block{l.blocks.length === 1 ? '' : 's'}{l.minutes ? ` · ${l.minutes} min` : ''}</span>
                    </button>
                    <span class="ce-move">
                      <Button size="sm" disabled={si === 0 && li === 0} aria-label={`Move “${l.title || 'lesson'}” up`} onclick={() => moveLesson(si, li, -1)}><Icon name="chevron-down" class="ce-up" width="13" height="13" aria-hidden="true" /></Button>
                      <Button size="sm" disabled={si === draft.sections.length - 1 && li === sec.lessons.length - 1} aria-label={`Move “${l.title || 'lesson'}” down`} onclick={() => moveLesson(si, li, 1)}><Icon name="chevron-down" width="13" height="13" aria-hidden="true" /></Button>
                    </span>
                  </li>
                {/each}
              </ul>
              <div class="ce-add">
                <NativeSelect size="sm" aria-label={`What the new lesson in section ${si + 1} starts with`} value={adding[sec.uid] ?? 'text'}
                  onchange={(e) => (adding[sec.uid] = e.currentTarget.value as BlockType)} class="ce-type">
                  {#each Object.entries(BLOCK_WORDS) as [t, w] (t)}<option value={t}>Starts with: {w.label}</option>{/each}
                </NativeSelect>
                <Button size="sm" onclick={() => addLesson(si)}><Icon name="plus" width="14" height="14" aria-hidden="true" /> Add lesson</Button>
              </div>
            </section>
          {/each}
          <div><Button onclick={addSection}><Icon name="plus" width="14" height="14" aria-hidden="true" /> Add a section</Button></div>
        </Card>
      {/if}
    </main>

    <aside class="ce-side" aria-label="Publish">
      <Card class="ce-card">
        <h2>Publish</h2>
        <dl class="ce-facts">
          <div><dt>Status</dt><dd>{status}{draft.sent ? `, ${ago(draft.sent)}` : ''}</dd></div>
          <div><dt>Saved</dt><dd role="status">{saved ? 'In this browser' : 'Saving…'}</dd></div>
          <div><dt>Subject</dt><dd>{subjectTitle}, {draft.unit}</dd></div>
        </dl>
        <Button variant="primary" disabled={problems.length > 0} onclick={() => (sending = true)}>Send for review</Button>
        <Button size="sm" onclick={saveFile}>Save to a file</Button>
        <p class="ce-hint">A maintainer checks it before it goes on the site. Only what you changed is sent.</p>
      </Card>

      {#if at && file.sections[at.si]?.lessons[at.li]}
        <Card class="ce-card">
          <h2>How it looks</h2>
          <CoursePreview {file} {data} unit={draft.unit} only={file.sections[at.si].lessons[at.li].id} />
        </Card>
      {/if}

      <Card class="ce-card">
        <h2>{problems.length ? `${problems.length} thing${problems.length === 1 ? '' : 's'} to fix` : 'Ready to send'}</h2>
        {#if problems.length}
          <ul class="ce-probs">
            {#each problems as p, i (i)}
              <li>{#if p.lesson}<button type="button" onclick={() => pick({ lesson: p.lesson, block: p.block })}>{p.text}</button>{:else}{p.text}{/if}</li>
            {/each}
          </ul>
        {:else}
          <p class="ce-hint">It keeps every rule a course needs.</p>
        {/if}
      </Card>

      <Card class="ce-card">
        <h2>Covers {allPoints.length - gaps.length} of {allPoints.length} spec points</h2>
        <Progress value={allPoints.length ? (allPoints.length - gaps.length) / allPoints.length : 0} label="Spec points covered" />
        {#if gaps.length}
          <Collapsible title={`Not covered yet (${gaps.length})`}>
            <ul class="ce-gaps">{#each gaps as p (p.id)}<li><span>{p.id}</span> {p.short}</li>{/each}</ul>
          </Collapsible>
        {/if}
      </Card>
    </aside>
  </div>
</div>

<SendCourse bind:open={sending} {draft} {base} {subjectTitle} onsent={() => (draft.sent = Date.now())} />

<style>
  .ce{padding:18px 28px 60px;display:flex;flex-direction:column;gap:16px}
  .ce-head{display:flex;flex-direction:column;gap:6px}
  .ce-crumbs{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:13px;color:var(--muted)}
  .ce-crumbs button{padding:0;border:0;background:none;color:var(--muted);font:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
  .ce-crumbs button:hover{color:var(--accent)}
  .ce-crumbs button:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:var(--r-sm)}
  .ce-crumbs [aria-current]{color:var(--ink)}
  .ce-title{display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px}
  .ce-title h1{margin:0;font-family:var(--f-display);font-size:28px;line-height:1.2;overflow-wrap:anywhere}
  .ce-title :global(.ce-view){margin-left:auto}
  .ce-grid{display:grid;grid-template-columns:230px minmax(0,1fr) 300px;gap:18px;align-items:start}
  .ce-layers{position:sticky;top:0;max-height:calc(100dvh - 120px);overflow-y:auto;padding:12px 10px;border:1px solid var(--hair);border-radius:var(--r-lg);background:var(--card)}
  .ce-main{display:flex;flex-direction:column;gap:14px;min-width:0}
  .ce-side{position:sticky;top:0;display:flex;flex-direction:column;gap:12px}
  .ce :global(.ce-card){display:flex;flex-direction:column;gap:12px;padding:16px 18px}
  h2{margin:0;font-size:15px}
  .ce-row{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:8px}
  .ce-f{display:flex;flex-direction:column;gap:6px}
  .ce-f>span{font-size:13px;font-weight:600}
  .ce-hint{margin:0;font-size:13px;line-height:1.45;color:var(--muted);overflow-wrap:anywhere}
  .ce-eye{margin:0;font:600 11px/1.3 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
  .ce-acts{display:flex;flex-wrap:wrap;align-items:center;gap:8px}

  .ce-sec{display:flex;flex-direction:column;gap:6px;padding:12px;border:1px solid var(--hair);border-radius:var(--r-md)}
  .ce-sh{display:flex;align-items:center;gap:6px}
  .ce-sh :global(input){flex:1;min-width:0;font-weight:600}
  .ce-n{flex:none;width:22px;font:600 12px/1 var(--f-mono);color:var(--muted);text-align:center}
  .ce :global(.ce-up){transform:rotate(180deg)}
  .ce-lessons{display:flex;flex-direction:column;margin:0;padding:0 0 0 28px;list-style:none}
  .ce-lessons li{display:flex;align-items:center;gap:6px;border-bottom:1px solid var(--hair)}
  .ce-lessons li:last-child{border-bottom:0}
  .ce-lesson{flex:1;min-width:0;display:flex;align-items:center;gap:9px;padding:9px 6px;border:0;border-radius:var(--r-sm);background:none;color:var(--ink);font:inherit;font-size:14px;text-align:left;cursor:pointer}
  .ce-lesson:hover{background:var(--card-hover)}
  .ce-lesson:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
  .ce-lt{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
  .ce-lm{font:500 11.5px/1.3 var(--f-mono);color:var(--muted);white-space:nowrap}
  .ce-dot{flex:none;width:7px;height:7px;border-radius:50%;background:var(--bad)}
  .ce-move{display:flex;gap:4px}
  .ce-add{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-left:28px}
  .ce-add :global(.ce-type){width:auto}

  .ce-facts{display:flex;flex-direction:column;gap:6px;margin:0}
  .ce-facts div{display:flex;justify-content:space-between;gap:10px;font-size:13px}
  .ce-facts dt{color:var(--muted)}
  .ce-facts dd{margin:0;font-weight:600;text-align:right}
  .ce-probs{display:flex;flex-direction:column;gap:6px;margin:0;padding-left:18px;font-size:13px;line-height:1.45}
  .ce-probs button{padding:0;border:0;background:none;color:var(--ink);font:inherit;text-align:left;cursor:pointer;text-decoration:underline;text-decoration-color:var(--hair);text-underline-offset:3px}
  .ce-probs button:hover{color:var(--accent)}
  .ce-probs button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
  .ce-gaps{display:flex;flex-direction:column;gap:4px;margin:6px 0 0;padding:0;list-style:none;font-size:13px;max-height:40vh;overflow-y:auto}
  .ce-gaps span{font:600 11.5px/1 var(--f-mono);color:var(--muted)}
  .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}

  @media (max-width:1280px){
    .ce-grid{grid-template-columns:230px minmax(0,1fr)}
    .ce-side{position:static;grid-column:2}
  }
  @media (max-width:900px){
    .ce-grid{grid-template-columns:minmax(0,1fr)}
    .ce-side{grid-column:auto}
    .ce-layers{position:static;max-height:50vh}
  }
  @media (max-width:760px){
    .ce{padding:14px 14px 40px}
    .ce-lessons,.ce-add{padding-left:0}
    .ce-move{display:none}
  }
</style>
