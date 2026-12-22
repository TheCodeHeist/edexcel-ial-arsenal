<script lang="ts">
  /* Separator (design-system/ui/separator.md): a hairline between groups. Decorative by default (screen readers
     skip it); `decorative={false}` makes it a real separator, for a break that means something. Vertical sits
     between items in a row. */
  let { orientation = 'horizontal', decorative = true, class: cls = '' }: {
    orientation?: 'horizontal' | 'vertical';
    decorative?: boolean;
    class?: string;
  } = $props();
</script>

<div class={['ui-separator', orientation, cls].filter(Boolean).join(' ')} role={decorative ? 'none' : 'separator'}
  aria-orientation={decorative ? undefined : orientation}></div>
