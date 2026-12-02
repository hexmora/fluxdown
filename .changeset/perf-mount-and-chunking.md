---
"@fluxdown/types": minor
"@fluxdown/core": minor
"@fluxdown/core-plugins": patch
"@fluxdown/react-base": patch
"@fluxdown/react-lynx": patch
"@fluxdown/vue-base": patch
"@fluxdown/solid": patch
"@fluxdown/svelte": patch
"@fluxdown/angular": patch
"@fluxdown/uni-app": patch
"fluxdown": patch
---

Add a `chunk` toggle to `CompilerConfig` (defaulting to `true` in renderer build presets) so non-streaming documents can opt out of block splitting, and optimize partial theme override style resolution in `fluxdown`:

- `@fluxdown/types`, `@fluxdown/core`, renderer presets: add required `chunk: boolean` to `CompilerConfig` / `TextChunkerConfig`, default `chunk: true` alongside the other build config defaults in every renderer preset, and support `build.chunk = false` in `TextChunker` with lazy `LexerChunker` initialization and dynamic toggling back to chunked mode.
- `fluxdown`: apply partial theme token overrides directly on top of precomputed `PRESET_STYLES` via `mapThemeOverridesToStyles` without deep-merging the full preset tree, and short-circuit `useThemeStyles` on identical theme references.
