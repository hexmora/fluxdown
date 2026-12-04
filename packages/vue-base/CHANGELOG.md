# @fluxdown/vue-base

## 0.2.3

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
  - @fluxdown/vue-base-plugins@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [feae5bf]
  - @fluxdown/core-plugins@0.14.1
  - @fluxdown/core@0.13.1
  - @fluxdown/utils@0.8.0
  - stative@2.2.0
  - @fluxdown/types@0.11.1
  - @fluxdown/vue-base-plugins@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [fba214a]
- Updated dependencies [fba214a]
- Updated dependencies [fba214a]
  - @fluxdown/core-plugins@0.14.0
  - @fluxdown/core@0.13.0
  - @fluxdown/types@0.11.0
  - @fluxdown/vue-base-plugins@0.2.1

## 0.2.0

### Minor Changes

- cedcaa2: Add Vue Lynx rendering and native plugins with the same themes, Markdown elements, and streaming effects as React Lynx. Rename the existing Lynx packages to React Lynx, and expose both frameworks in the website, documentation, and release consumer checks.

  Use Shiki's Oniguruma WebAssembly engine for both Lynx renderers so code highlighting also works on Android QuickJS, and keep syntax colors current when themes change during initialization.

  Preserve measured Shad token widths when the parent reports its initial layout width, keeping the gradient consistent across both frameworks and native hosts.

  Expand Vue Lynx suffix keyframes for its native encoder while preserving React Lynx animation timing and opacity.

  Share the Vue renderer lifecycle, reconciliation, and host-independent render plugins through `@fluxdown/vue-base` and `@fluxdown/vue-base-plugins`, keeping DOM and Lynx attributes, styles, and animations in their platform packages.

  Align Lynx plugin exports and base directories with the other plugin packages. Keep code blocks readable without highlighting when Shiki initialization or tokenization fails.

  Import shared Vue plugins and contracts directly from `@fluxdown/vue-base-plugins`. Use `TexMathJaxPlugin` for Lynx Full formulas, match the Vue MathJax extension set, and provide optional native Prism highlighting.

### Patch Changes

- Updated dependencies [cedcaa2]
  - @fluxdown/vue-base-plugins@0.2.0
