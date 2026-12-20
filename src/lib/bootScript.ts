/* The before-first-paint scripts (src/scripts/boot-*.js) need to know what kind of screen this is before any module
   loads, so they get the one surface rule (src/scripts/surface-rule.js) pasted in front of them, inside the same
   wrapper, here. Layouts inline the result and hash it for the CSP. */
import rule from '../scripts/surface-rule.js?raw';

const ruleScript = rule.replace(/^export function /m, 'function ');

/** The boot script with arsenalSurface(pref) defined in front of it, without adding anything to window. */
export function withSurfaceRule(boot: string): string {
  return `(function(){\n${ruleScript}\n${boot}\n})();`;
}
