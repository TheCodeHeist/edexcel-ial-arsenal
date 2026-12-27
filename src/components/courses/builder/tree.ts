/* A lesson's blocks as an outline (courseRules.ts): kept flat, in order, with each heading holding what follows it up
   to the next heading as big as it. These read and move that outline, for the lesson editor and the Layers panel,
   so a heading always moves with everything under it. */

type B = { type: string; level?: number };
const isH = (b: B) => b.type === 'heading';

/** How deep each block sits: 0 for a big heading (or anything before the first heading), 1 under it, 2 under a
    small heading inside a big one. */
export function blockDepths(blocks: B[]): number[] {
  let h2 = false, h3 = false;
  return blocks.map((b) => {
    if (isH(b)) {
      if (b.level === 3) { h3 = true; return h2 ? 1 : 0; }
      h2 = true; h3 = false; return 0;
    }
    return (h2 ? 1 : 0) + (h3 ? 1 : 0);
  });
}

/** How many blocks move with block i: a heading and everything under it, or just the one block. */
export function blockSpan(blocks: B[], i: number): number {
  const b = blocks[i];
  if (!b || !isH(b)) return 1;
  let j = i + 1;
  while (j < blocks.length && !(isH(blocks[j]) && (blocks[j].level ?? 2) <= (b.level ?? 2))) j++;
  return j - i;
}

/** Move block i (with what's under it) one place up or down. A block steps into or out of a heading's part one block
    at a time; a heading swaps with the heading of its own size next to it, each taking its part along. Returns the
    block's new index. */
export function moveBlock<T extends B>(blocks: T[], i: number, by: -1 | 1): number {
  const span = blockSpan(blocks, i);
  const h = isH(blocks[i]);
  if (by > 0) {
    const k = i + span;
    if (k >= blocks.length) return i;
    const step = h && isH(blocks[k]) && (blocks[k].level ?? 2) === (blocks[i].level ?? 2) ? blockSpan(blocks, k) : 1;
    const moved = blocks.splice(i, span);
    blocks.splice(i + step, 0, ...moved);
    return i + step;
  }
  if (i === 0) return i;
  let j = i - 1;
  if (h) {
    // the start of the heading of the same size just before (past any smaller ones inside its part), if nothing bigger
    // is in between
    const mine = blocks[i].level ?? 2;
    for (let x = i - 1; x >= 0; x--) {
      if (!isH(blocks[x]) || (blocks[x].level ?? 2) > mine) continue;
      if ((blocks[x].level ?? 2) === mine) j = x;
      break;
    }
  }
  const moved = blocks.splice(i, span);
  blocks.splice(j, 0, ...moved);
  return j;
}

/** A new heading takes the size of the heading before it, so it starts as that one's neighbour. */
export const headingLevel = (blocks: B[], at: number): 2 | 3 =>
  ([...blocks.slice(0, at)].reverse().find(isH)?.level === 3 ? 3 : 2);
