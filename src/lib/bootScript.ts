/* The before-first-paint scripts (src/scripts/boot-*.js) need to know what kind of screen this is before any module
   loads, so they get the one surface rule (src/scripts/surface-rule.js) pasted in front of them, inside the same
   wrapper, here. Layouts inline the result and hash it for the CSP. The narrowest window a sidebar docks in
   (ui/sidebar) comes along as arsenalDockMin, so the boot scripts make room by the same rule. */
import rule from '../scripts/surface-rule.js?raw';
import { DOCK_MIN } from '../components/ui/sidebar/dock';

const ruleScript = rule.replace(/^export function /m, 'function ') + `\nvar arsenalDockMin = ${JSON.stringify(DOCK_MIN)};`;

/** The boot script with arsenalSurface(pref) and arsenalDockMin defined in front of it, without adding anything to window. */
export function withSurfaceRule(boot: string): string {
  return `(function(){\n${ruleScript}\n${boot}\n})();`;
}
