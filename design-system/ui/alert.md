# Alert

`src/components/ui/alert/`. A note, warning or error inside the page. A question that needs an answer is an
[Alert Dialog](alert-dialog.md); news that passes is a [Toast](toast.md).

```svelte
<script lang="ts">import { Alert, alertClass } from '../ui/alert';</script>
<Alert class="paper-note" title="Note">{note}</Alert>                       <!-- the amber box with "!" -->
<Alert tone="bad" variant="inline" role="alert">{error}</Alert>            <!-- one red line -->
<p class={alertClass({ tone: 'bad', variant: 'inline', class: 'field-error' })} data-list-problem hidden>…</p>
```

- `box`: tinted with the tone, an icon (! for warn and bad, i for info, ✓ for good), an optional bold lead (`title`).
- `inline`: one tinted line under the thing it is about.
- Tones: `warn` (amber, the default), `bad`, `info`, `good`.
- Errors that appear after an action want `role="alert"`; quieter news `role="status"`.

Its class is `.ui-notice` (`.ui-alert` is the alert dialog's). The question notes keep `paper-note`, which Kernel
reads. A hand-built "!" (`<span class="bang">`) fails the build; the paper list's small "!" marker is in the baseline.
