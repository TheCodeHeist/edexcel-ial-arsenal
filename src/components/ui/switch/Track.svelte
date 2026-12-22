<script lang="ts">
  /* The switch's track on its own, for a row that is already the control (a Ctrl+K result that flips a setting): it
     only shows the state, so it is hidden from screen readers and the row says on or off itself. */
  let { on }: { on: boolean } = $props();
</script>

<span class="ui-switch-track" class:on aria-hidden="true"><i></i></span>
