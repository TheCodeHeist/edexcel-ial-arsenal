/* The class behind a Toggle chip (design-system/ui/toggle.md), for markup that can't use the component: an Astro page
   whose script reads the chips (TypeFilter.astro). The name is the old one (fchip), so the labs look the same. */
export function toggleClass(cls: string | null = '') {
  return ['fchip', cls ?? ''].filter(Boolean).join(' ');
}
