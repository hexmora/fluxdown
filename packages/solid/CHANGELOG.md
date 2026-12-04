# @fluxdown/solid

## 0.2.5

### Patch Changes

- 2c8ac6e: Add a `chunk` toggle to `CompilerConfig` (defaulting to `true` in renderer build presets) so non-streaming documents can opt out of block splitting, and optimize partial theme override style resolution in `fluxdown`:

  - `@fluxdown/types`, `@fluxdown/core`, renderer presets: add required `chunk: boolean` to `CompilerConfig` / `TextChunkerConfig`, default `chunk: true` alongside the other build config defaults in every renderer preset, and support `build.chunk = false` in `TextChunker` with lazy `LexerChunker` initialization and dynamic toggling back to chunked mode.
  - `fluxdown`: apply partial theme token overrides directly on top of precomputed `PRESET_STYLES` via `mapThemeOverridesToStyles` without deep-merging the full preset tree, and short-circuit `useThemeStyles` on identical theme references.

- Updated dependencies [2c8ac6e]
- Updated dependencies [4ef1797]
  - @fluxdown/types@0.12.0
  - @fluxdown/core@0.14.0
  - @fluxdown/core-plugins@0.14.2
  - stative@2.3.1
  - @fluxdown/solid-plugins@0.2.4

## 0.2.4

### Patch Changes

- Updated dependencies [feae5bf]
  - @fluxdown/core-plugins@0.14.1
  - @fluxdown/core@0.13.1
  - @fluxdown/utils@0.8.0
  - stative@2.2.0
  - @fluxdown/solid-plugins@0.2.3
  - @fluxdown/types@0.11.1

## 0.2.3

### Patch Changes

- fba214a: Update cross-framework patch and reactivity regression fixtures for the shared remark-plugin admission contract.
- fba214a: Resolve plugin enablement and constructor configuration through optional static `enabled` and `prepareConfig` hooks across all plugin types. Keep context outside instances and refresh active pluggables when reactive inputs change.

  Include `TexRepairPlugin` in the default core repair preset. Core plugins depend on KaTeX to select a valid streaming prefix when no custom `render` is supplied; renderer plugins use this preset without separate repair registration.

  Keep repair output intact across all renderer adapters, including trailing TeX whitespace and empty pending formulas. Validate streaming TeX in the repair layer and preserve lazy loading in renderer components, with an empty loading placeholder instead of raw-source flashes. Default compiler presets now include KaTeX; MathJax-only syntax is deferred until the formula closes unless a custom validator is configured.

- Updated dependencies [fba214a]
- Updated dependencies [fba214a]
- Updated dependencies [fba214a]
  - @fluxdown/core-plugins@0.14.0
  - @fluxdown/core@0.13.0
  - @fluxdown/types@0.11.0
  - @fluxdown/solid-plugins@0.2.2

## 0.2.2

### Patch Changes

- a6380c3: Move documentation links and package homepages to https://fluxdown.dev/.
- 65f128e: Require a current-clock reader for custom smooth tickers and provide the shared implementation on BaseSmoothTicker. Keep deterministic ticker fixtures on the same arrival and frame clock.
- Updated dependencies [a6380c3]
- Updated dependencies [65f128e]
- Updated dependencies [65f128e]
- Updated dependencies [65f128e]
  - @fluxdown/core@0.12.8
  - @fluxdown/core-plugins@0.13.0
  - @fluxdown/solid-plugins@0.2.1
  - @fluxdown/types@0.10.2
  - @fluxdown/utils@0.7.3
  - stative@2.1.1

## 0.2.1

### Patch Changes

- 0889ca7: Clarify streaming Markdown package descriptions and keywords, and link each package to its framework's documentation.
- Updated dependencies [0889ca7]
  - @fluxdown/core@0.12.7

## 0.2.0

### Minor Changes

- 44a3c8d: Add Solid components and plugin presets for static and streaming Markdown, with full, lite, and raw entry points.

  Keep chunk animation batches stable when earlier batches settle into text.

  Keep native animation internals out of SVG blur props when rendering on the web.

### Patch Changes

- Updated dependencies [44a3c8d]
  - @fluxdown/solid-plugins@0.2.0
  - @fluxdown/core-plugins@0.12.3
