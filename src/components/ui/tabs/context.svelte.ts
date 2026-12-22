/* What the parts of a Tabs share: the chosen tab, how to choose, the ids that tie a tab to its panel, and which tabs
   have a panel (so a tab only says aria-controls when there is one). */
import { getContext, setContext } from 'svelte';

export interface TabsContext {
  readonly value: unknown;
  select(v: unknown): void;
  tabId(v: unknown): string;
  panelId(v: unknown): string;
  readonly panels: Set<unknown>;
}

const KEY = Symbol('ui-tabs');
export const setTabs = (ctx: TabsContext) => setContext(KEY, ctx);
export function useTabs(part: string): TabsContext {
  const ctx = getContext<TabsContext | undefined>(KEY);
  if (!ctx) throw new Error(`<Tabs.${part}> must be inside <Tabs.Root>.`);
  return ctx;
}
