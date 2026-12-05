/* The question bank's text, fetched only for a text search: each checked question's parts' printed words. */
import type { APIRoute } from 'astro';
import { PAPER_SUBJECTS } from '../../../../data/paperSubjects';
import { bankText } from '../../../../lib/papers/bankData';
import type { Subject } from '../../../../lib/papers/types';

export function getStaticPaths() {
  return PAPER_SUBJECTS.map((s) => ({ params: { subject: s.id } }));
}

export const GET: APIRoute = ({ params }) =>
  new Response(JSON.stringify(bankText(params.subject as Subject)), { headers: { 'Content-Type': 'application/json' } });
