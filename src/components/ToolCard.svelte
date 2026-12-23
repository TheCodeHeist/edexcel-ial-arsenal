<script lang="ts">
  /* One tool as a glass card. Rendered to static HTML on subject pages and live inside ToolFinder on the home page. */
  import type { Tool } from '../data/tools';
  import { subjectById } from '../data/subjects';
  import Art from './Art.svelte';
  import { Badge } from './ui/badge';
  import { cardClass } from './ui/card';
  import { nextLabPath } from '../data/nextLabs';
  // next: on a redesign page, a lab that has moved opens its redesign page straight away (src/data/nextLabs.ts)
  let { tool, i = 0, next = false }: { tool: Tool; i?: number; next?: boolean } = $props();
  const href = $derived((next && nextLabPath(tool.href)) || tool.href);
  const subject = $derived(subjectById(tool.subject)!);
  const unitNs = $derived(tool.units.map((c) => subject.units.find((u) => u.code === c)?.badge).filter(Boolean));
  const unitLabel = $derived(unitNs.length === 1 ? `Unit ${unitNs[0]}` : `Units ${unitNs.slice(0, -1).join(', ')} & ${unitNs.at(-1)}`);
</script>

<a class={cardClass({ class: 'card' })} {href} data-kind={tool.kind.toLowerCase()} style="--hue: var({subject.hue}); --i: {i}">
  <div class="art"><Art name={tool.art} /></div>
  <div class="kind"><span>{tool.kind}</span><small><span class="subj">{subject.name} · </span>{unitLabel}</small></div>
  <h3>{tool.title}</h3>
  <p>{tool.blurb}</p>
  <div class="meta">
    {#each tool.topics as t}<Badge>{t}</Badge>{/each}
  </div>
</a>
