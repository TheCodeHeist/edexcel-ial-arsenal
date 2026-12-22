<script lang="ts" generics="T extends string">
  /* Kept for the labs (on hold): second-level tabs are <Tabs.Root> + <Tabs.List> now (ui/tabs,
     design-system/ui/tabs.md). New code uses that; this only passes through to it. Each option is [value, label, count?]. */
  import * as Tabs from './tabs';
  let { options, value = $bindable(), label, onchange }: {
    options: readonly (readonly [T, string, (number | string)?])[]; value: T; label: string; onchange?: (v: T) => void;
  } = $props();
</script>

<Tabs.Root bind:value onValueChange={(v) => onchange?.(v)}>
  <Tabs.List {label} {options} />
</Tabs.Root>
