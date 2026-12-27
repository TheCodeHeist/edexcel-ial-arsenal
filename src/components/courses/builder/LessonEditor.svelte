<script lang="ts">
  /* One lesson being written in the course builder: its type, title, time and spec points, then the part that
     depends on its type (a video or notes, the lesson's words, a quiz, a lab, or the spec points to practise).

     An AI-written lesson is a starting point anyone may improve (docs/decisions.md): the first change a writer
     makes to its words or questions makes it theirs, so it's credited to them and no longer marked as AI. */
  import { Input } from '../../ui/input';
  import { NativeSelect } from '../../ui/native-select';
  import * as ToggleGroup from '../../ui/toggle-group';
  import { toast } from '../../ui/toast';
  import PointPicker from './PointPicker.svelte';
  import WrittenField from './WrittenField.svelte';
  import QuizEditor from './QuizEditor.svelte';
  import { blankQuestion, type BuilderData, type EditLesson, type LessonType } from './draft.svelte';
  import { TYPE_WORDS } from './words';

  let { lesson = $bindable(), groups, data, unit }: {
    lesson: EditLesson;
    groups: BuilderData['units'][number]['groups'];
    data: BuilderData;
    unit: string;
  } = $props();

  const unitPoints = $derived(new Set(groups.flatMap((g) => g.points.map((p) => p.id))));
  const onUnit = $derived(data.resources.filter((r) => r.points.some((p) => unitPoints.has(p))));
  const others = $derived(data.resources.filter((r) => !r.points.some((p) => unitPoints.has(p))));
  const labs = $derived([...data.labs].sort((a, b) => Number(b.units.includes(unit)) - Number(a.units.includes(unit))));

  function setType(t: LessonType) {
    lesson.type = t;
    if (t === 'quiz' && !lesson.questions.length) lesson.questions.push(blankQuestion());
    if ((t === 'article' || t === 'quiz') && !lesson.source) lesson.source = 'student';
  }

  // a video or notes is either one already on the site or a new link, which becomes a resource once approved
  let mode = $state<'pick' | 'link'>('pick');
  $effect.pre(() => { if (lesson.link && !lesson.resource) mode = 'link'; });
  function setMode(m: 'pick' | 'link') {
    if (m === 'link') { lesson.resource = undefined; lesson.link ??= { url: '', title: '', creator: '', kind: 'video' }; }
    else lesson.link = undefined;
  }
  function pickResource(id: string) {
    lesson.resource = id || undefined;
    // a lesson on a video covers what the video covers, unless the writer already said
    const r = data.resources.find((x) => x.id === id);
    if (r && !lesson.points.length) lesson.points = r.points.filter((p) => unitPoints.has(p));
    if (r && !lesson.title.trim()) lesson.title = r.title;
  }

  function claim() {
    if (lesson.source !== 'ai') return;
    lesson.source = 'student';
    lesson.by = undefined;
    lesson.checked = undefined;
    toast("This lesson is yours now: it'll be credited to you, and maintainers check it before it goes live.");
  }
  // a change inside the quiz (typing, or picking the right answer) counts; just clicking into a box doesn't
  const claimClick = (e: MouseEvent) => { if ((e.target as HTMLElement).closest('button')) claim(); };
</script>

<div class="le">
  <div class="le-row">
    <label class="le-f le-type">
      <span>Type</span>
      <NativeSelect value={lesson.type} onchange={(e) => setType(e.currentTarget.value as LessonType)}>
        {#each Object.entries(TYPE_WORDS) as [t, w] (t)}<option value={t}>{w.label}</option>{/each}
      </NativeSelect>
    </label>
    <label class="le-f le-title">
      <span>Title</span>
      <Input bind:value={lesson.title} placeholder="What students will see in the list" />
    </label>
    <label class="le-f le-min">
      <span>Minutes</span>
      <Input type="number" min="1" max="599" inputmode="numeric" value={lesson.minutes ?? ''}
        oninput={(e) => { const n = Number(e.currentTarget.value); lesson.minutes = n > 0 ? Math.round(n) : undefined; }} />
    </label>
  </div>
  <p class="le-hint">{TYPE_WORDS[lesson.type].hint}</p>

  {#if lesson.type === 'resource'}
    <ToggleGroup.Root label="Where the video or notes come from" value={mode} onValueChange={(v) => { mode = v === 'link' ? 'link' : 'pick'; setMode(mode); }}
      options={[['pick', 'One already on the site'], ['link', 'Paste a link']]} />
    {#if mode === 'pick'}
      <label class="le-f">
        <span>Video or notes</span>
        <NativeSelect value={lesson.resource ?? ''} onchange={(e) => pickResource(e.currentTarget.value)}>
          <option value="">Choose one…</option>
          {#if onUnit.length}
            <optgroup label={`On ${unit}'s spec points`}>
              {#each onUnit as r (r.id)}<option value={r.id}>{r.title} ({r.creator})</option>{/each}
            </optgroup>
          {/if}
          {#if others.length}
            <optgroup label="Everything else">
              {#each others as r (r.id)}<option value={r.id}>{r.title} ({r.creator})</option>{/each}
            </optgroup>
          {/if}
        </NativeSelect>
      </label>
      {#if !data.resources.length}<p class="le-hint">There are no videos or notes on the site for this subject yet. Paste a link instead.</p>{/if}
    {:else if lesson.link}
      <div class="le-grid">
        <label class="le-f le-wide"><span>Link</span><Input type="url" bind:value={lesson.link.url} placeholder="https://…" /></label>
        <label class="le-f"><span>Its title</span><Input bind:value={lesson.link.title} /></label>
        <label class="le-f"><span>Who made it</span><Input bind:value={lesson.link.creator} placeholder="The channel or website" /></label>
        <label class="le-f"><span>What it is</span>
          <NativeSelect bind:value={lesson.link.kind}>
            <option value="video">Video</option><option value="lecture">Lecture</option><option value="notes">Notes</option>
            <option value="examples">Worked examples</option><option value="interactive">Interactive</option><option value="other">Something else</option>
          </NativeSelect>
        </label>
      </div>
      <p class="le-hint">A maintainer checks the link before the course goes live. It then joins the site's videos and notes, credited to whoever made it.</p>
    {/if}
  {:else if lesson.type === 'article' || lesson.type === 'quiz'}
    {#if lesson.source === 'ai'}
      <p class="le-ai">An AI wrote this lesson first{lesson.checked ? ', and a maintainer checked it' : ''}. Change anything and it becomes yours, credited to you.</p>
    {/if}
    <div oninput={claim} onclick={claimClick} role="presentation">
      {#if lesson.type === 'article'}
        <WrittenField bind:value={lesson.text} label="The lesson" rows={12}
          placeholder={'Write it as you would explain it to a friend.\nMaths goes between dollar signs: $x^2 + 3x$, or $$\\int_0^1 x\\,dx$$ on its own line.'} />
      {:else}
        <QuizEditor bind:questions={lesson.questions} />
      {/if}
    </div>
  {:else if lesson.type === 'lab'}
    {#if labs.length}
      <div class="le-grid">
        <label class="le-f"><span>Lab</span>
          <NativeSelect bind:value={lesson.slug}>
            <option value="">Choose one…</option>
            {#each labs as t (t.slug)}<option value={t.slug}>{t.title}{t.units.includes(unit) ? '' : ` (${t.units.join(', ')})`}</option>{/each}
          </NativeSelect>
        </label>
        <label class="le-f"><span>Which tab (optional)</span><Input bind:value={lesson.tab} /></label>
      </div>
      <WrittenField bind:value={lesson.text} label="What to try in it (optional)" rows={4} />
    {:else}
      <p class="le-hint">This subject has no labs yet. Pick another type.</p>
    {/if}
  {/if}

  <PointPicker {groups} bind:chosen={lesson.points}
    label={lesson.type === 'practice' ? 'Spec points to practise' : 'Spec points it covers'} />
</div>

<style>
  .le{display:flex;flex-direction:column;gap:12px}
  .le-row{display:grid;grid-template-columns:minmax(130px,1fr) minmax(0,3fr) 96px;gap:10px;align-items:end}
  .le-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(220px,100%),1fr));gap:10px}
  .le-wide{grid-column:1/-1}
  .le-f{display:flex;flex-direction:column;gap:6px;min-width:0}
  .le-f>span{font-size:13px;font-weight:600}
  .le-hint{margin:0;font-size:13px;line-height:1.45;color:var(--muted)}
  .le-ai{margin:0;padding:9px 12px;border-radius:var(--r-md);background:var(--accent-soft);font-size:13.5px;line-height:1.45}
  :root[data-surface="phone"] .le-row{grid-template-columns:1fr 96px}
  :root[data-surface="phone"] .le-title{grid-column:1/-1;grid-row:1}
</style>
