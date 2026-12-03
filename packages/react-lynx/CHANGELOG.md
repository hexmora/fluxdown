# @fluxdown/lynx

## 0.4.3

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
  - @fluxdown/react-lynx-plugins@0.4.3

## 0.4.2

### Patch Changes

- Updated dependencies [feae5bf]
  - @fluxdown/core-plugins@0.14.1
  - @fluxdown/core@0.13.1
  - @fluxdown/utils@0.8.0
  - stative@2.2.0
  - @fluxdown/react-lynx-plugins@0.4.2
  - @fluxdown/types@0.11.1

## 0.4.1

### Patch Changes

- fba214a: Update cross-framework patch and reactivity regression fixtures for the shared remark-plugin admission contract.
- Updated dependencies [fba214a]
- Updated dependencies [fba214a]
- Updated dependencies [fba214a]
  - @fluxdown/core-plugins@0.14.0
  - @fluxdown/core@0.13.0
  - @fluxdown/types@0.11.0
  - @fluxdown/react-lynx-plugins@0.4.1

## 0.4.0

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
  - @fluxdown/react-lynx-plugins@0.4.0

## 0.3.2

### Patch Changes

- a6380c3: Move documentation links and package homepages to https://fluxdown.dev/.
- Updated dependencies [a6380c3]
- Updated dependencies [65f128e]
- Updated dependencies [65f128e]
- Updated dependencies [65f128e]
  - @fluxdown/core@0.12.8
  - @fluxdown/core-plugins@0.13.0
  - @fluxdown/lynx-plugins@0.3.1
  - @fluxdown/types@0.10.2
  - @fluxdown/utils@0.7.3
  - stative@2.1.1

## 0.3.1

### Patch Changes

- 0889ca7: Clarify streaming Markdown package descriptions and keywords, and link each package to its framework's documentation.
- Updated dependencies [0889ca7]
  - @fluxdown/core@0.12.7

## 0.3.0

### Minor Changes

- 3efd67a: Remove the component-level getProps option and consistently use the built-in Lynx attribute mapping. Customize native attributes and interactions through render or slot plugins; render plugins retain their getProps helper.

### Patch Changes

- Updated dependencies [53d58c8]
  - @fluxdown/lynx-plugins@0.3.0

## 0.2.0

### Minor Changes

- c9598c5: Add a ReactLynx renderer with full, lite and raw components, native element plugins, themes and streaming effects. Preserve JSX for the host application's ReactLynx compiler and provide Storybook examples and renderer tests.

  Use a host-compatible clock for streaming mappers when the browser Performance API is unavailable.

  Bundle the headless Markdown parser dependencies with their DOM-free entity decoder so Lynx consumers do not require application-level resolution aliases.

### Patch Changes

- Updated dependencies [c9598c5]
  - @fluxdown/lynx-plugins@0.2.0
  - @fluxdown/core@0.12.6
  - @fluxdown/core-plugins@0.12.2
  - @fluxdown/utils@0.7.2
