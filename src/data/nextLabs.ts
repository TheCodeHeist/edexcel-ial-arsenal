/* The labs that have moved into the redesign (issue: the labs in the new design, one at a time).
   Each one has a second page at /next/<subject>/<slug>/ on the redesign's shell (src/layouts/LabShell.astro); its
   Classic page stays where it was. Students on the new design are sent to the /next/ page before the first paint
   (boot-sim.js, through <html data-next-lab> from Sim.astro), and links on the redesign's pages go straight there.
   Add a lab here in the same PR that adds its /next/ page. When every lab is in, the list and the redirects go. */
export const NEXT_LABS: readonly string[] = ['/chemistry/d-block-colour-bench/', '/chemistry/acid-base-lab/', '/physics/projectile-lab/', '/maths/decision-lab/', '/chemistry/energetics-lab/', '/physics/circuit-builder/', '/maths/mechanics-lab/', '/chemistry/atoms-bonding-lab/', '/physics/star-lab/', '/maths/stats-lab/', '/physics/fields-lab/', '/physics/particle-lab/', '/physics/waves-lab/', '/chemistry/kinetics-lab/', '/maths/graph-lab/', '/chemistry/carbon-alchemy/'];

const withSlash = (p: string) => (p.endsWith('/') ? p : `${p}/`);

/** The redesign's page for a lab's Classic path, or null when that lab hasn't moved yet. */
export function nextLabPath(path: string): string | null {
  const p = withSlash(path);
  return NEXT_LABS.includes(p) ? `/next${p}` : null;
}
