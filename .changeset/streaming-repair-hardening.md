---
"@fluxdown/core-plugins": patch
"@fluxdown/core": patch
---

Harden streaming Markdown repair and incremental chunking boundaries:

- Preserve literal over-indented code-fence lines via Micromark line-prefix indentation capture with a pure source-provenance fallback (supporting cloned/positionless ASTs and respecting `indentedCode: false`).
- Restrict speculative streaming math repairs to physically open GFM table cells via a single boundary pass.
- Defer cleanup of empty pending list-marker paragraphs/lists until after all tail repairs finish so preceding unclosed blocks are never prematurely re-repaired.
- Prevent `LexerChunker` from mistaking `- | -` list items for GFM table delimiters, and keep ≥4-column indented fences and list items intact when `indentedCode` is disabled without premature checkpoint sealing.
- Preserve verified multiline container provenance, pass-scoped open phrasing continuation repair, verified paragraph autolink-literal provenance/label handling, open table-cell odd trailing backslash holding at physical EOF, quoted nested-list table header suppression, and provenance preservation when stripping line-start `!`.
