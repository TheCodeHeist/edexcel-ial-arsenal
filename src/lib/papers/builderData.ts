/* What the course builder needs to know about a subject, as plain data built at build time: its units and their spec
   points, its videos and notes, its labs, its past papers, and its live course files. Course Studio (builder/) builds a page per
   subject with this inside, so the browser never loads the registry itself. */
import type { Subject } from './types';
import type { BuilderData } from '../../components/courses/builder/draft.svelte';
import { topicList, resourcesFor, papersFor, walkthroughsFor, paperWalkthroughs } from './registry';
import { courseFiles, courseUnits, paperName } from './courses';
import { TOOLS } from '../../data/tools';

export function builderData(subject: Subject): BuilderData {
  // the units a course can be for, as the site shows them: no practical-skills units
  const open = new Set(courseUnits(subject).map((u) => u.code));
  return {
    subject,
    units: (topicList(subject)?.units ?? []).filter((u) => open.has(u.code)).map((u) => ({
      code: u.code, title: u.title,
      groups: u.groups.map((g) => ({ id: g.id, title: g.title, points: g.points.map((p) => ({ id: p.id, short: p.short })) })),
    })),
    resources: resourcesFor(subject).map((r) => ({ id: r.id, title: r.title, type: r.type, creator: r.creator, points: r.points })),
    labs: TOOLS.filter((t) => t.subject === subject).map((t) => ({ slug: t.slug, title: t.title, units: t.units })),
    papers: papersFor(subject).filter((p) => open.has(p.unit)).reverse().map((p) => ({
      id: p.id, unit: p.unit, name: paperName(p), questions: p.questions.length,
      videos: p.questions.filter((q) => walkthroughsFor(p, q).length).length,
      whole: paperWalkthroughs(p).length,
    })),
    courses: courseFiles(subject),
  };
}
