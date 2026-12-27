<script lang="ts">
  /* Courses, the studio's content list: every course on the site and every draft in this browser, in one table, with
     where each stands. Live: on the site, untouched here. Changes in progress: a draft of changes to a live course.
     Draft: a new course, or someone's own version of one. Sent: sent for review (it can be sent again after more
     changes). A unit filter and a search narrow it; New course starts one for the unit picked. */
  import { Button } from '../../src/components/ui/button';
  import { Badge } from '../../src/components/ui/badge';
  import { Input } from '../../src/components/ui/input';
  import { NativeSelect } from '../../src/components/ui/native-select';
  import { Empty } from '../../src/components/ui/empty';
  import { Icon } from '../../src/components/ui/icon';
  import type { BuilderData, Draft } from '../../src/components/courses/builder/draft.svelte';

  let { data, drafts, onopen, onstart, onedit, oncopy, onremove }: {
    data: BuilderData;
    drafts: Draft[];
    onopen: (d: Draft) => void;
    onstart: (unit: string) => void;
    onedit: (unit: string, id: string) => void;
    oncopy: (unit: string, id: string) => void;
    onremove: (d: Draft) => void;
  } = $props();

  let unit = $state('');
  let query = $state('');
  // empty means the unit list's first; the units never change while the page is open
  let picked = $state('');
  const newUnit = $derived(picked || data.units[0]?.code || '');

  type Row = { key: string; title: string; unit: string; lessons: number; status: 'Live' | 'Changes in progress' | 'Draft' | 'Sent'; updated?: number; by: string; live?: string; draft?: Draft };
  const lessons = (sections: { lessons: unknown[] }[]) => sections.reduce((n, s) => n + s.lessons.length, 0);
  const rows = $derived.by((): Row[] => {
    const mine = new Map(drafts.map((d) => [d.key, d]));
    const out: Row[] = data.courses.map((c) => {
      const d = mine.get(`${c.unit}/${c.id}`);
      return { key: `${c.unit}/${c.id}`, title: d?.title || c.file.title, unit: c.unit, lessons: d ? lessons(d.sections) : lessons(c.file.sections),
               status: d ? (d.sent ? 'Sent' : 'Changes in progress') : 'Live', updated: d?.updated, by: (c.file.by ?? []).map((x) => x.name).join(', '), live: c.id, draft: d };
    });
    for (const d of drafts) if (!d.base) out.push({ key: d.key, title: d.title || 'Untitled course', unit: d.unit, lessons: lessons(d.sections),
      status: d.sent ? 'Sent' : 'Draft', updated: d.updated, by: d.you?.name || 'You', draft: d });
    const q = query.trim().toLowerCase();
    return out.filter((r) => (!unit || r.unit === unit) && (!q || r.title.toLowerCase().includes(q)))
      .sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0) || a.unit.localeCompare(b.unit) || a.title.localeCompare(b.title));
  });
  const TONE = { Live: 'good', 'Changes in progress': 'accent', Draft: 'neutral', Sent: 'warn' } as const;
  const when = (t?: number) => (t ? new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
</script>

<div class="cms-body">
  <header class="cms-head">
    <div>
      <h1>Courses</h1>
      <p class="hint">Every course on the site, and your drafts in this browser.</p>
    </div>
    <div class="new">
      <NativeSelect size="sm" aria-label="Unit of the new course" value={newUnit} onchange={(e) => (picked = e.currentTarget.value)} class="new-unit">
        {#each data.units as u (u.code)}<option value={u.code}>{u.code} {u.title}</option>{/each}
      </NativeSelect>
      <Button variant="primary" onclick={() => onstart(newUnit)}><Icon name="plus" width="14" height="14" aria-hidden="true" /> New course</Button>
    </div>
  </header>

  <div class="tools">
    <Input type="search" bind:value={query} placeholder="Search by title" aria-label="Search courses" class="search" />
    <NativeSelect size="sm" aria-label="Unit" bind:value={unit} class="unit-pick">
      <option value="">All units</option>
      {#each data.units as u (u.code)}<option value={u.code}>{u.code} {u.title}</option>{/each}
    </NativeSelect>
  </div>

  {#if rows.length}
    <div class="ui-table-wrap">
      <table class="ui-table list">
        <thead><tr><th scope="col">Title</th><th scope="col">Unit</th><th scope="col">Lessons</th><th scope="col">Status</th><th scope="col">Last saved</th><th scope="col"><span class="sr">Actions</span></th></tr></thead>
        <tbody>
          {#each rows as r (r.key)}
            <tr>
              <th scope="row"><span class="who">
                {#if r.draft}<button type="button" class="open" onclick={() => onopen(r.draft!)}>{r.title}</button>
                {:else}<span class="name">{r.title}</span>{/if}
                {#if r.by}<small>by {r.by}</small>{/if}
              </span></th>
              <td class="mono">{r.unit}</td>
              <td class="mono">{r.lessons}</td>
              <td><Badge tone={TONE[r.status]}>{r.status}</Badge></td>
              <td class="when">{when(r.updated)}</td>
              <td class="acts">
                {#if r.draft}
                  <Button size="sm" onclick={() => onopen(r.draft!)}>Open</Button>
                  <Button size="sm" variant="danger" onclick={() => onremove(r.draft!)}>{r.live ? 'Drop changes' : 'Delete'}</Button>
                {:else if r.live}
                  <Button size="sm" onclick={() => onedit(r.unit, r.live!)}>Suggest changes</Button>
                  <Button size="sm" onclick={() => oncopy(r.unit, r.live!)}>Make my own version</Button>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <Empty title={query || unit ? 'Nothing matches' : 'No courses yet'}>
      <p>{query || unit ? 'Try another unit or search.' : 'Nobody has written a course for this subject yet. Start the first one with New course.'}</p>
    </Empty>
  {/if}
</div>

<style>
  .cms-body{padding:24px 28px 60px;display:flex;flex-direction:column;gap:16px}
  .cms-head{display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:12px}
  .cms-head h1{margin:0;font-family:var(--f-display);font-size:28px}
  .hint{margin:2px 0 0;font-size:13.5px;color:var(--muted)}
  .new,.tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
  .new :global(.new-unit){width:auto;max-width:260px}
  .tools :global(.search){flex:1;min-width:200px;max-width:360px}
  .tools :global(.unit-pick){width:auto}
  .list{width:100%}
  .who{display:flex;flex-direction:column;gap:2px}
  .list small{font-weight:400;font-size:12px;color:var(--muted)}
  .open{padding:0;border:0;background:none;color:var(--ink);font:inherit;font-weight:600;text-align:left;cursor:pointer}
  .open:hover{color:var(--accent)}
  .open:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:var(--r-sm)}
  .mono{font:500 12.5px/1.4 var(--f-mono)}
  .when{font-size:12.5px;color:var(--muted);white-space:nowrap}
  .acts{white-space:nowrap;text-align:right}
  .acts :global(.btn),.acts :global(a){margin-left:6px}
  .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  @media (max-width:760px){ .cms-body{padding:18px 14px 40px} }
</style>
