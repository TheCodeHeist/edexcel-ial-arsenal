<script lang="ts">
  /* Which spec points a lesson covers: the unit's points as ticks, grouped by spec section, folded away until opened.
     The summary line names the chosen ones, so the fold can stay shut once they're picked. */
  import { Collapsible } from '../../ui/collapsible';
  import { Checkbox } from '../../ui/checkbox';

  let { groups, chosen = $bindable(), label = 'Spec points it covers' }: {
    groups: { id: string; title: string; points: { id: string; short: string }[] }[];
    chosen: string[];
    label?: string;
  } = $props();
  const order = $derived(groups.flatMap((g) => g.points.map((p) => p.id)));
  function toggle(id: string, on: boolean) {
    const set = new Set(chosen);
    if (on) set.add(id); else set.delete(id);
    chosen = order.filter((x) => set.has(x));
  }
</script>

<Collapsible variant="box" class="pp">
  {#snippet trigger()}
    <span class="pp-t">{label}</span>
    <span class="pp-n">{chosen.length ? chosen.join(', ') : 'none yet'}</span>
  {/snippet}
  <div class="pp-gs">
    {#each groups as g (g.id)}
      <fieldset class="pp-g">
        <legend>{g.title}</legend>
        {#each g.points as p (p.id)}
          <Checkbox checked={chosen.includes(p.id)} onchange={(e) => toggle(p.id, e.currentTarget.checked)}><span class="pp-id">{p.id}</span> {p.short}</Checkbox>
        {/each}
      </fieldset>
    {/each}
  </div>
</Collapsible>

<style>
  .pp-t{font-size:13.5px}
  .pp-n{font:500 12px/1.3 var(--f-mono);color:var(--muted)}
  .pp-gs{padding:10px 14px 12px !important;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(260px,100%),1fr));gap:12px 18px}
  .pp-g{display:flex;flex-direction:column;gap:6px;margin:0;padding:0;border:0;min-width:0}
  .pp-g legend{margin-bottom:4px;padding:0;font:600 11px/1.3 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
  .pp-g :global(.ui-check){font-size:13.5px}
  .pp-id{font:600 11.5px/1 var(--f-mono);color:var(--muted)}
</style>
