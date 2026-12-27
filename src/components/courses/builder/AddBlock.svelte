<script lang="ts">
  /* "Add a block": a menu of the kinds of block, put in where the button is (between two blocks, or at the end). */
  import * as DropdownMenu from '../../ui/dropdown-menu';
  import { buttonClass } from '../../ui/button';
  import { Icon } from '../../ui/icon';
  import { BLOCK_WORDS } from './words';
  import type { BlockType } from './draft.svelte';

  let { onadd, label = 'Add a block', compact = false }: {
    onadd: (type: BlockType) => void;
    label?: string;
    /** a small + between two blocks, rather than a full button */
    compact?: boolean;
  } = $props();
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger class={buttonClass({ size: 'sm', class: compact ? 'ab-plus' : '' })} aria-label={compact ? label : undefined} title={compact ? label : undefined}>
    <Icon name="plus" width="14" height="14" aria-hidden="true" />{#if !compact} {label}{/if}
  </DropdownMenu.Trigger>
  <DropdownMenu.Content {label}>
    {#each Object.entries(BLOCK_WORDS) as [t, w] (t)}
      <DropdownMenu.Item onSelect={() => onadd(t as BlockType)}>
        <span class="ab-i"><Icon name={w.icon} width="15" height="15" aria-hidden="true" />{w.label}</span>
      </DropdownMenu.Item>
    {/each}
  </DropdownMenu.Content>
</DropdownMenu.Root>

<style>
  .ab-i{display:inline-flex;align-items:center;gap:9px}
  :global(.ab-plus){width:28px;height:28px;padding:0;justify-content:center;border-radius:50%}
</style>
