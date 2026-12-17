# U3 — moderation and resource safety checkpoint (2026-12-17)

- Integration baseline: `8251c183b7f98ed82c1559127c577a4f7052d5f2` (U2, upstream architecture).
- Prior fork source: `e352d56b8842c953e17a8133de9a29cd0a2a51f8`.
- Scope: moderation workflow, resource probe and preview safety, regression tests and docs; no registry changes,
  Worker, gateway activation, GitHub App settings, credentials, production settings or changes to upstream/main.

## Local isolated validation
- 7 approval snapshot tests, 11 resource/security tests, 3 workflow tests (including four mocked report outcomes
  and a local bare-Git creation-only lease), 25 actual registry-module fixture assertions.
- YAML parsing and all five shell blocks passed syntax validation; scoped diff whitespace check passed.
- The registry-module test initially exposed a fixture-loader mismatch with TypeScript type stripping; corrected
  the fixture harness and reran it successfully. The resource link workflow now rejects failed/incomplete reports
  before contacting GitHub, and edit handling revokes stale approval before form-kind validation.

## Acceptance gates
- Before advancing integration: run the full contribution registry suite, U2 draft/lifecycle/sizing/motion tests,
  full Astro/Svelte build, accessibility and route checks on the exact candidate in a read-only GitHub Actions job.
- Actual App-created issue-to-PR workflow acceptance is still unverified. Do not use real issues or registry data
  for this exercise; a future isolated fixture workflow must demonstrate invalid, manual, duplicate and stale cases.
- Direct PDF preview sandbox and Drive rendering need real-browser/phone testing with approved resource fixtures.
  URL syntax and pinned DNS are not malware screening. The final human PR review remains required.
