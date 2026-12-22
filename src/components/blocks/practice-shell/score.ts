/* The running score a lab's Practice tab keeps: right and total answers, the current and best streak, and a tally per
   topic for the topic list. The lab owns the object (it saves it and shows it in the status line); the practice shell
   only adds to it. */

export interface PScore { right: number; total: number; streak: number; best: number; by?: Record<string, [number, number]> }

/** What every lab's question generator returns. A lab's own Question type adds its `figure`. */
export interface PracticeQuestion<T extends string = string> {
  topic: T;
  prompt: string;
  options: string[];
  answer: string;
  working: string[];
  why: string;
}

/** Count one answer: the totals, the streak and the topic's own tally. */
export function record(score: PScore, topic: string, hit: boolean) {
  score.total++;
  const was = score.by?.[topic] ?? [0, 0];
  score.by = { ...(score.by ?? {}), [topic]: [was[0] + (hit ? 1 : 0), was[1] + 1] };
  if (hit) { score.right++; score.streak++; score.best = Math.max(score.best, score.streak); } else score.streak = 0;
}
