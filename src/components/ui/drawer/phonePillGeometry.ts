/** The reviewed phone rail is 52px high; the open panel uses a modest fixed 24px radius. */
export function phonePillRadius(progress: number): string {
  return `${26 - 2 * Math.max(0, Math.min(1, progress))}px`;
}
