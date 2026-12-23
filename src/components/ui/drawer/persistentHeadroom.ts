/** A tall nonmodal phone sheet must leave the sticky lab header's controls reachable. */
export function persistentHeadroom(area: HTMLElement, fallback: number, expandedTop: number, width: number): number {
  if (document.documentElement.dataset.surface !== 'phone') return fallback;
  const header = area.closest('.wrap')?.querySelector<HTMLElement>('header.top');
  if (!header?.offsetHeight) return fallback;

  const dock = area.getBoundingClientRect();
  const centre = dock.left + dock.width / 2;
  // Measure the sticky resting header, not its transient page-entry translation.
  const stickyTop = parseFloat(getComputedStyle(header).top) || 0;
  const headerOffset = stickyTop - header.getBoundingClientRect().top;
  const left = centre - width / 2, right = centre + width / 2;
  const obstructs = Array.from(header.querySelectorAll<HTMLElement>(
    ':scope > .top-tools > button, :scope > .brand .home-link, :scope > .tabs > button',
  )).some(node => {
    const r = node.getBoundingClientRect();
    return r.height > 0 && r.bottom + headerOffset > expandedTop && r.left < right && r.right > left;
  });

  return obstructs ? Math.max(fallback, Math.ceil(stickyTop + header.offsetHeight) + 4) : fallback;
}
