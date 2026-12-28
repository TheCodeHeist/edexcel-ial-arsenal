<script lang="ts">
  /* Videos and notes: the subject's library of outside resources, as the studio's media page. A lesson can use any of
     them. A new one isn't added here: it's pasted as a link into a lesson, and joins the library, credited to its
     maker, once a maintainer approves the course. */
  import { Input } from '../../src/components/ui/input';
  import { NativeSelect } from '../../src/components/ui/native-select';
  import { Empty } from '../../src/components/ui/empty';
  import type { BuilderData } from '../../src/components/courses/builder/draft.svelte';

  let { data }: { data: BuilderData } = $props();
  let unit = $state('');
  let query = $state('');
  const TYPES: Record<string, string> = { video: 'Video', lecture: 'Lecture', notes: 'Notes', examples: 'Worked examples', interactive: 'Interactive', other: 'Other' };
  const inUnit = $derived(new Set(data.units.find((u) => u.code === unit)?.groups.flatMap((g) => g.points.map((p) => p.id)) ?? []));
  const rows = $derived(data.resources.filter((r) => (!unit || r.points.some((p) => inUnit.has(p) || p === unit))
    && (!query.trim() || `${r.title} ${r.creator}`.toLowerCase().includes(query.trim().toLowerCase()))));
</script>

<div class="cms-body">
  <header class="cms-head">
    <h1>Videos and notes</h1>
    <p class="hint">Made by others and credited to them. To add a new one, paste its link into a lesson: it joins this list once the course is approved.</p>
  </header>
  <div class="tools">
    <Input type="search" bind:value={query} placeholder="Search by title or maker" aria-label="Search videos and notes" class="search" />
    <NativeSelect size="sm" aria-label="Unit" bind:value={unit} class="unit-pick">
      <option value="">All units</option>
      {#each data.units as u (u.code)}<option value={u.code}>{u.code} {u.title}</option>{/each}
    </NativeSelect>
  </div>
  {#if rows.length}
    <div class="ui-table-wrap">
      <table class="ui-table">
        <thead><tr><th scope="col">Title</th><th scope="col">Type</th><th scope="col">Made by</th><th scope="col">Spec points</th></tr></thead>
        <tbody>
          {#each rows as r (r.id)}
            <tr><th scope="row">{r.title} <span class="mono id" title="Its id, for writing a lesson in Markdown">![[{r.id}]]</span></th><td>{TYPES[r.type] ?? r.type}</td><td>{r.creator}</td><td class="mono">{r.points.join(', ')}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <Empty title={data.resources.length ? 'Nothing matches' : 'None yet'}>
      <p>{data.resources.length ? 'Try another unit or search.' : 'This subject has no videos or notes on the site yet. Paste a link into a lesson to add the first.'}</p>
    </Empty>
  {/if}
</div>

<style>
  .cms-body{padding:24px 28px 60px;display:flex;flex-direction:column;gap:16px}
  .cms-head h1{margin:0;font-family:var(--f-display);font-size:28px}
  .hint{margin:4px 0 0;font-size:13.5px;color:var(--muted);max-width:640px}
  .tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
  .tools :global(.search){flex:1;min-width:200px;max-width:360px}
  .tools :global(.unit-pick){width:auto}
  table{width:100%}
  th[scope="row"]{text-align:left;font-weight:600}
  .mono{font:500 12px/1.4 var(--f-mono);color:var(--muted)}
  .id{display:block;font-weight:400;margin-top:2px}
  @media (max-width:760px){ .cms-body{padding:18px 14px 40px} }
</style>
