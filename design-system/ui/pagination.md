# Pagination

`src/components/ui/pagination/`. Two forms:

```svelte
<script lang="ts">import { Pagination, PaginationSteps } from '../ui/pagination';</script>
<!-- numbered pages of results -->
<Pagination label="Result pages" {page} {pages} busy={loading} onpage={go} range="21–40 of 400" />
<!-- the big Previous / Next under a question shown one at a time -->
<PaginationSteps label="Questions" prev="Question 3" next="Question 5" onprev={back} onnext={on}>
  {#snippet end()}<Button variant="primary" size="lg" onclick={mark}>Mark my answers</Button>{/snippet}
</PaginationSteps>
```

- `Pagination` shows the first, the last and two pages either side of the current one (`pageList()`), with `…`
  for the gaps. On a phone the range goes on its own line.
- `PaginationSteps` names where each step goes. Leave `prev` or `next` out at an end; `end` takes Next's place on
  the last one. Its classes stay `.pq-pager` / `.pq-pg`, which the print rules hide.

Used by the question bank, the question pager on paper and topic pages, and mocks. A hand-built `pq-pager`,
`pager` or `pnum` fails the build.
