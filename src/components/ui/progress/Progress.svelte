<script lang="ts">
  /* Progress (design-system/ui/progress.md): how full something is, as a thin rounded bar: a share of a free
     allowance, how often a topic comes up. `value` is 0 to 1. `color` is any CSS colour (a topic's hue); `tone="bad"`
     turns it red when it is running low. With `label` it is a progressbar for screen readers; without one it is
     decoration beside a number that already says it. Width comes from the place (class), 72px by default. */
  let { value, label, color, tone, class: cls = '' }: {
    value: number;
    label?: string;
    color?: string;
    tone?: 'bad' | 'good';
    class?: string;
  } = $props();
  const pct = $derived(Math.round(Math.max(0, Math.min(1, value)) * 100));
</script>

<span class={['ui-progress', tone && `tone-${tone}`, cls].filter(Boolean).join(' ')} style={color ? `--progress-c:${color}` : undefined}
  role={label ? 'progressbar' : undefined} aria-label={label} aria-valuenow={label ? pct : undefined} aria-valuemin={label ? 0 : undefined}
  aria-valuemax={label ? 100 : undefined} aria-hidden={label ? undefined : 'true'}><i style={`width:${pct}%`}></i></span>
