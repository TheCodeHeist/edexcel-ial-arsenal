<script lang="ts">
  /* Kept so the labs' imports keep working while they are on hold: the copy chip is ui/copy-button now. */
  import { CopyButton } from './copy-button';

  let { text, label = 'Copy as text' }: { text: string | (() => string); label?: string } = $props();
</script>

<CopyButton {text} ariaLabel={label} />
