/* A course's length in words: "40 min", "about 2 hours". Shared by the course pages. */
export function hours(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.round(minutes / 30) / 2;
  return `about ${h} ${h === 1 ? 'hour' : 'hours'}`;
}
