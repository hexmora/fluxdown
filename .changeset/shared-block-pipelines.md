---
"stative": minor
"@fluxdown/core": patch
---

Add the `useShared` hook to `stative` for lazy, reference-counted closure pooling scoped to a `once` closure's lifecycle.

Use `useShared` in `@fluxdown/core` (`useSharedRemarks` and `useSharedRehypes`) so unpatched blocks share document-level remark and rehype plugin pipelines while keeping patched blocks isolated and preserving lazy initialization, empty-document reclamation, and `block.fork()` ownership. Upgrade `MarkdownCompiler` to a 4-slot LRU processor cache with an O(1) array-reference fast path.
