/* What the course builder needs to know about a subject, as plain data built at build time: its units and their spec
   points, its videos and notes, its labs, and its live course files. Both places the builder runs (the site's
   /next/<subject>/courses/build/ page and the standalone app in builder/) hand it this, so the browser never loads the
   registry itself. */
import type { Subject } from './types';
import type { BuilderData } from '../../components/courses/builder/draft.svelte';
import { topicList, resourcesFor } from './registry';
import { courseFiles } from './courses';
import { TOOLS } from '../../data/tools';

export function builderData(subject: Subject): BuilderData {
  return {
    subject,
    units: (topicList(subject)?.units ?? []).map((u) => ({
      code: u.code, title: u.title,
      groups: u.groups.map((g) => ({ id: g.id, title: g.title, points: g.points.map((p) => ({ id: p.id, short: p.short })) })),
    })),
    resources: resourcesFor(subject).map((r) => ({ id: r.id, title: r.title, type: r.type, creator: r.creator, points: r.points })),
    labs: TOOLS.filter((t) => t.subject === subject).map((t) => ({ slug: t.slug, title: t.title, units: t.units })),
    courses: courseFiles(subject),
  };
}
