/* Which page numbers a pager shows: the first, the last, and two either side of the current one, with a gap ('…')
   wherever numbers are skipped. 1 … 4 5 [6] 7 8 … 20. */
export function pageList(cur: number, last: number): (number | '…')[] {
  const set = new Set([1, last, cur - 2, cur - 1, cur, cur + 1, cur + 2].filter((x) => x >= 1 && x <= last));
  const xs = [...set].sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  xs.forEach((x, i) => { if (i && x - xs[i - 1] > 1) out.push('…'); out.push(x); });
  return out;
}
