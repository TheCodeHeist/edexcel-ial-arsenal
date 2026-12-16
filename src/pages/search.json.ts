/* What the command palette (CommandPalette.svelte) searches besides its own list: every past paper, every spec point
   that has questions, and the community resources. Built once as a static file and fetched the first time a student
   opens search, so no page carries it. Keys are short because there are well over a thousand entries. */
import type { APIRoute } from 'astro';
import { PAPER_SUBJECTS } from '../data/paperSubjects';
import { papersFor, paperSlug, seriesName, topicList, partsByTopic, resourcesFor } from '../lib/papers/registry';
import type { SearchIndex } from '../lib/searchIndex';

export const GET: APIRoute = () => {
  const out: SearchIndex = { papers: [], topics: [], resources: [] };
  for (const s of PAPER_SUBJECTS) {
    for (const p of papersFor(s.id)) out.papers.push([s.id, p.unit, paperSlug(p), seriesName(p)]);
    const asked = partsByTopic(s.id);
    for (const u of topicList(s.id)?.units ?? []) for (const g of u.groups) for (const t of g.points) {
      if (asked.has(t.id)) out.topics.push([s.id, u.code, t.id, t.short, t.text]);
    }
    for (const r of resourcesFor(s.id)) out.resources.push([s.id, r.title, r.creator ?? '', r.points]);
  }
  return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json' } });
};
