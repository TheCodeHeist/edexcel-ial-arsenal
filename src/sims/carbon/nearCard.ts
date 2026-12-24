/* Defer repeated molecular drawing DOM until a card is approaching the
   viewport. One observer for the lab, generous overscan for quick swipes.
   Outer SVG dimensions and all text remain present from the start. */
const draws = new WeakMap<Element, () => void>();
let observer: IntersectionObserver | undefined;

export function nearCard(node: HTMLElement, draw: () => void) {
  if (!('IntersectionObserver' in window)) { draw(); return; }
  observer ??= new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      draws.get(entry.target)?.();
      draws.delete(entry.target);
      observer!.unobserve(entry.target);
    }
  }, { rootMargin: '1000px 0px' });
  const reveal = () => {
    draw();
    draws.delete(node);
    observer!.unobserve(node);
  };
  draws.set(node, reveal);
  observer.observe(node);
  // A keyboard or pointer may reach a card before the observer's next turn.
  node.addEventListener('focusin', reveal);
  node.addEventListener('pointerdown', reveal, { passive: true });
  return {
    destroy() {
      observer!.unobserve(node);
      draws.delete(node);
      node.removeEventListener('focusin', reveal);
      node.removeEventListener('pointerdown', reveal);
    },
  };
}

export interface QuizSession {
  options: string[];
  picked: string | null;
}
