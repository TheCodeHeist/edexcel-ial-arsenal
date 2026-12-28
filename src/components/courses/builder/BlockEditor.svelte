<script lang="ts">
  /* One block of a lesson being written: the fields its kind needs (courseRules.ts says what each must have). A
     heading's level sets where it sits in the lesson's outline; a table is edited as a grid, its first row the
     heading row; a video or notes is one already on the site or a pasted link, which becomes a resource once the
     course is approved. */
  import { Input } from '../../ui/input';
  import { NativeSelect } from '../../ui/native-select';
  import { Button } from '../../ui/button';
  import * as ToggleGroup from '../../ui/toggle-group';
  import PointPicker from './PointPicker.svelte';
  import WrittenField from './WrittenField.svelte';
  import QuizEditor from './QuizEditor.svelte';
  import type { BuilderData, EditBlock, EditLesson } from './draft.svelte';

  let { block = $bindable(), lesson, groups, data, unit }: {
    block: EditBlock;
    /** the lesson it's in, so a video can fill in the lesson's title and spec points when they're empty */
    lesson: EditLesson;
    groups: BuilderData['units'][number]['groups'];
    data: BuilderData;
    unit: string;
  } = $props();

  const unitPoints = $derived(new Set(groups.flatMap((g) => g.points.map((p) => p.id))));
  const onUnit = $derived(data.resources.filter((r) => r.points.some((p) => unitPoints.has(p))));
  const others = $derived(data.resources.filter((r) => !r.points.some((p) => unitPoints.has(p))));
  const labs = $derived([...data.labs].sort((a, b) => Number(b.units.includes(unit)) - Number(a.units.includes(unit))));
  const papers = $derived(data.papers.filter((p) => p.unit === unit));
  const paper = $derived(papers.find((p) => p.id === block.paper));
  // what's been filmed of a paper, for its option in the list
  const filmed = (p: (typeof papers)[number]) => [p.whole && 'whole-paper video', p.videos && `videos for ${p.videos} of ${p.questions} questions`].filter(Boolean).join(', ');
  function pickPaper(id: string) {
    block.paper = id;
    const p = papers.find((x) => x.id === id);
    if (p && !lesson.title.trim()) lesson.title = `${p.name}, question by question`;
  }

  let mode = $state<'pick' | 'link'>('pick');
  $effect.pre(() => { if (block.link && !block.resource) mode = 'link'; });
  function setMode(m: 'pick' | 'link') {
    mode = m;
    if (m === 'link') { block.resource = undefined; block.link ??= { url: '', title: '', creator: '', kind: 'video' }; }
    else block.link = undefined;
  }
  function pickResource(id: string) {
    block.resource = id || undefined;
    // a lesson on a video covers what the video covers, unless the writer already said
    const r = data.resources.find((x) => x.id === id);
    if (r && !lesson.points.length) lesson.points = r.points.filter((p) => unitPoints.has(p));
    if (r && !lesson.title.trim()) lesson.title = r.title;
  }

  const cols = $derived(block.rows[0]?.length ?? 0);
  const addRow = () => block.rows.push(Array(cols).fill(''));
  const addCol = () => { if (cols < 8) block.rows.forEach((r) => r.push('')); };
  const dropRow = (i: number) => block.rows.splice(i, 1);
  const dropCol = (k: number) => block.rows.forEach((r) => r.splice(k, 1));
</script>

{#if block.type === 'heading'}
  <div class="bk-row">
    <Input bind:value={block.text} placeholder="e.g. Multiplying powers" aria-label="Heading" class="bk-grow" />
    <ToggleGroup.Root label="Heading size" value={String(block.level)} onValueChange={(v) => (block.level = v === '3' ? 3 : 2)}
      options={[['2', 'Big'], ['3', 'Small']]} />
  </div>
{:else if block.type === 'text'}
  <WrittenField bind:value={block.text} label="Text" rows={7}
    placeholder={'Write it as you would explain it to a friend.\nMaths goes between dollar signs: $x^2 + 3x$, or $$\\int_0^1 x\\,dx$$ on its own line.'} />
{:else if block.type === 'table'}
  <div class="bk-tw">
    <table class="bk-t">
      <tbody>
        {#each block.rows as row, i (i)}
          <tr>
            {#each row as _, k (k)}
              <td><Input bind:value={block.rows[i][k]} aria-label={`${i === 0 ? 'Heading' : `Row ${i}`}, column ${k + 1}`} placeholder={i === 0 ? 'Heading' : ''} class={i === 0 ? 'bk-th' : ''} /></td>
            {/each}
            <td class="bk-x">{#if i > 0 && block.rows.length > 2}<Button size="sm" aria-label={`Remove row ${i}`} onclick={() => dropRow(i)}>×</Button>{/if}</td>
          </tr>
        {/each}
        {#if cols > 1}
          <tr>{#each block.rows[0] as _, k (k)}<td class="bk-x"><Button size="sm" aria-label={`Remove column ${k + 1}`} onclick={() => dropCol(k)}>×</Button></td>{/each}<td></td></tr>
        {/if}
      </tbody>
    </table>
  </div>
  <div class="bk-row">
    <Button size="sm" onclick={addRow}>Add a row</Button>
    <Button size="sm" disabled={cols >= 8} onclick={addCol}>Add a column</Button>
  </div>
{:else if block.type === 'resource'}
  <ToggleGroup.Root label="Where the video or notes come from" value={mode} onValueChange={(v) => setMode(v === 'link' ? 'link' : 'pick')}
    options={[['pick', 'One already on the site'], ['link', 'Paste a link']]} />
  {#if mode === 'pick'}
    <label class="bk-f">
      <span>Video or notes</span>
      <NativeSelect value={block.resource ?? ''} onchange={(e) => pickResource(e.currentTarget.value)}>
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
    {#if !data.resources.length}<p class="bk-hint">There are no videos or notes on the site for this subject yet. Paste a link instead.</p>{/if}
  {:else if block.link}
    <div class="bk-grid">
      <label class="bk-f bk-wide"><span>Link</span><Input type="url" bind:value={block.link.url} placeholder="https://…" /></label>
      <label class="bk-f"><span>Its title</span><Input bind:value={block.link.title} /></label>
      <label class="bk-f"><span>Who made it</span><Input bind:value={block.link.creator} placeholder="The channel or website" /></label>
      <label class="bk-f"><span>What it is</span>
        <NativeSelect bind:value={block.link.kind}>
          <option value="video">Video</option><option value="lecture">Lecture</option><option value="notes">Notes</option>
          <option value="examples">Worked examples</option><option value="interactive">Interactive</option><option value="other">Something else</option>
        </NativeSelect>
      </label>
    </div>
    <p class="bk-hint">A maintainer checks the link before the course goes live. It then joins the site's videos and notes, credited to whoever made it.</p>
  {/if}
{:else if block.type === 'quiz'}
  <QuizEditor bind:questions={block.questions} />
{:else if block.type === 'lab'}
  {#if labs.length}
    <div class="bk-grid">
      <label class="bk-f"><span>Lab</span>
        <NativeSelect bind:value={block.slug}>
          <option value="">Choose one…</option>
          {#each labs as t (t.slug)}<option value={t.slug}>{t.title}{t.units.includes(unit) ? '' : ` (${t.units.join(', ')})`}</option>{/each}
        </NativeSelect>
      </label>
      <label class="bk-f"><span>Which tab (optional)</span><Input bind:value={block.tab} /></label>
    </div>
    <p class="bk-hint">Say what to try in it in a text block next to it.</p>
  {:else}
    <p class="bk-hint">This subject has no labs yet. Remove this block, or pick another kind.</p>
  {/if}
{:else if block.type === 'paper'}
  {#if papers.length}
    <label class="bk-f"><span>Past paper</span>
      <NativeSelect value={block.paper} onchange={(e) => pickPaper((e.currentTarget as HTMLSelectElement).value)}>
        <option value="">Choose one…</option>
        {#each papers as p (p.id)}{@const has = filmed(p)}<option value={p.id}>{p.name}{has ? ` (${has})` : ''}</option>{/each}
      </NativeSelect>
    </label>
    <p class="bk-hint">{paper && !paper.videos && !paper.whole ? 'Nobody has filmed this paper yet, so the lesson lists its questions without videos.' : 'Students sit it on its own page first, then watch it worked through: the whole paper, each question, or both, as channels have filmed it.'}</p>
  {:else}
    <p class="bk-hint">This unit has no past papers on the site yet. Remove this block, or pick another kind.</p>
  {/if}
{:else}
  <PointPicker {groups} bind:chosen={block.points} label="Spec points to practise" />
{/if}

<style>
  .bk-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
  .bk-row :global(.bk-grow){flex:1;min-width:200px}
  .bk-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(220px,100%),1fr));gap:10px}
  .bk-wide{grid-column:1/-1}
  .bk-f{display:flex;flex-direction:column;gap:6px;min-width:0}
  .bk-f>span{font-size:13px;font-weight:600}
  .bk-hint{margin:0;font-size:13px;line-height:1.45;color:var(--muted)}
  .bk-tw{overflow-x:auto}
  .bk-t{border-collapse:separate;border-spacing:4px;margin:-4px}
  .bk-t td{padding:0;min-width:110px}
  .bk-t td.bk-x{min-width:0;text-align:center}
  .bk-t :global(.bk-th){font-weight:700}
</style>
