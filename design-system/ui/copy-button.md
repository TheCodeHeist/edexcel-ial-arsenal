# Copy Button

`src/components/ui/copy-button/`. Copies something people will reuse and says "Copied" for a moment; if the
browser won't allow it, it says "Select the text".

```svelte
<script lang="ts">import { CopyButton, copyText } from '../ui/copy-button';</script>
<CopyButton text={plain} ariaLabel="Copy as text" />                                     <!-- the small chip -->
<CopyButton look="default" text={() => location.href} label="Copy link" copied="Link copied" />  <!-- a Button -->
```

`copyText(text)` is the same copy for code that has its own button (Kernel's copy icon, the booklet's values, the
search palette, the contribution form): it falls back to the old textarea trick and resolves `true` when it worked.

The labs still import the old `ui/CopyButton.svelte`, which now passes straight through to this one. Calling
`navigator.clipboard.writeText` directly fails the build (`lib/kernel/handoff.ts` copies pictures and is in the
baseline).
