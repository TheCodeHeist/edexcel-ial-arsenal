<script lang="ts">
  /* A compound you can tap or drag into the circle. */
  import { CP, CLASSN } from './data';
  import { useCarbon } from './app.svelte';
  import Mol from './Mol.svelte';
  import { nearCard } from './nearCard';
  let { id, fresh = false, target = false, i = 0 }: { id: string; fresh?: boolean; target?: boolean; i?: number } = $props();
  const app = useCarbon();
  const C = $derived(CP[id]);
  let near = $state(false);
  const paint = $derived(i < 12 || near);
</script>

<button class="cc" use:nearCard={() => near = true} style:--i={Math.min(i, 14)} class:fresh class:target class:in-slot={app.inSlot('c:' + id)} type="button" data-no-drag data-item="c:{id}" title={C.n}>
  <span class="mv"><Mol {id} {paint} /></span><span class="nm">{C.n}</span><span class="cl">{CLASSN[C.cls]}</span>
</button>
