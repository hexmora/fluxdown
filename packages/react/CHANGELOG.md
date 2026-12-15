# fluxdown

## 0.14.7

### Patch Changes

- 9710309: Hide the GFM footnotes `.sr-only` heading visually, restore default list markers and task-list checkbox sizing under CSS resets, stop forcing inline images into centered blocks via `:only-child`, inherit contextual color in `StrongRenderer`, and avoid left-clipping overflowing Pele diagrams.
- Updated dependencies [9710309]
  - @fluxdown/react-plugins@0.12.6

## 0.14.6

### Patch Changes

- 2c8ac6e: Add a `chunk` toggle to `CompilerConfig` (defaulting to `true` in renderer build presets) so non-streaming documents can opt out of block splitting, and optimize partial theme override style resolution in `fluxdown`:

  - `@fluxdown/types`, `@fluxdown/core`, renderer presets: add required `chunk: boolean` to `CompilerConfig` / `TextChunkerConfig`, default `chunk: true` alongside the other build config defaults in every renderer preset, and support `build.chunk = false` in `TextChunker` with lazy `LexerChunker` initialization and dynamic toggling back to chunked mode.
  - `fluxdown`: apply partial theme token overrides directly on top of precomputed `PRESET_STYLES` via `mapThemeOverridesToStyles` without deep-merging the full preset tree, and short-circuit `useThemeStyles` on identical theme references.

- Updated dependencies [2c8ac6e]
  - @fluxdown/react-base@0.14.5
  - @fluxdown/react-base-plugins@0.11.5
  - @fluxdown/react-plugins@0.12.5

## 0.14.5

### Patch Changes

- feae5bf: Reduce the React bundle footprint, eliminate duplicate frontend runtime packages, and optimize streaming and cold-render hot paths across the React dependency chain without breaking the declarative `stative` architecture or public behavior.

  Inline the lightweight math micromark syntax extension, relax `@types/hast`, replace synchronous KaTeX prefix validation in `TexRepairPlugin` with a lightweight recursive-descent TeX validator, replace non-parser `mdast-util-from-markdown` decoding with `decodeMarkdownString` while externalizing `character-entities` in `@fluxdown/core`, and replace `rehype-raw` (`parse5` / `entities`) with an O(N) zero-allocation fast-path HAST HTML5 fragment parser.

  Provide zero-dependency lodash-aligned utilities in `@fluxdown/utils` and `stative` internals to remove `lodash-es` from runtime dependencies across the React chain. Optimize `stative` reactive state graph slots (`__stateNode`, `__closureContext`), root-node `settle()` fast paths, and `observeState` subscriptions in `@fluxdown/react-hooks`. Optimize `processMdast`, repair scheduling/source tracking, `TextChunker` section reuse, provider-level slot composition (`useComposedSlots`), `BlockReconciler` plugin ordering, `getReactProps`, and `FluxdownRaw` style memoization.

- Updated dependencies [feae5bf]
  - @fluxdown/react-base-plugins@0.11.4
  - @fluxdown/react-base@0.14.4
  - @fluxdown/react-plugins@0.12.4
  - @fluxdown/utils@0.8.0

## 0.14.4

### Patch Changes

- fba214a: Preserve escaped and entity-encoded literals during streaming repairs using node-local source metadata, without position-based lookups. Improve pending lists, tasks, headings, nested emphasis and strikethrough, multi-backtick code, partial fences, links, images, and character references. Keep completed syntax and ambiguous prose intact, respect the active strikethrough configuration, and skip source-dependent checks when source metadata is unavailable. Separate shared syntax helpers from repair infrastructure.

  Hold uncertain ordered-list digits only during ending repair. Stabilize incomplete HTML attributes, autolinks, reference definitions, and inline formatting in open table cells. Keep incomplete TeX in its math mode and render its longest engine-accepted prefix, caching checked endpoints across appended input and preserving repair metadata through HTML parsing. Restore literal input when ending repairs are disabled, and avoid invalid HTML nesting in table and display-math rendering.

  Continue tail repairs after reference-node replacement, hold matching delayed-definition labels until their role is known, and support streamed links and images in open table cells. Keep unresolved explicit references in document scope so chunked rendering preserves them while later definitions and titles arrive. Preserve verified open-cell boundaries for one repair pass without retaining stale source, and resolve list structure before inline repairs consume its provenance. Cover these combinations with character-by-character streaming regressions through the repair pipeline and the React renderer.

  Evaluate plugin admission through enabled(context), keep behavior in constructor options, and identify syntax dependencies with plugin keys. Keep table preparation in its repair plugin, source invalidation in shared repair infrastructure, and syntax-specific helpers in their owning plugins. Run TeX prefix validation and bounded prefix caching in the default core TeX repair plugin so renderers receive repaired data directly. KaTeX validates prefixes by default, while renderer components retain lazy loading. Disabling table repair also disables its cross-plugin boundary preparation.

  Plugin classes may provide static enabled(context) and static prepareConfig(context, outerConfig) to resolve admission and constructor options before instantiation. Returning null preserves the outer options. Repair implementations also provide prepare(node). The base classes supply the default static enablement and configuration methods, and the no-op repair preparation method. Concrete syntax configuration stays in the owning plugins rather than the pluggable assembler.

- fba214a: Preserve text colors and surface backgrounds with transparent Shad masks, including blockquotes and inline formatting. Keep quoted lists muted, nested quote edge spacing consistent, and quote corners aligned in right-to-left layouts.

  Allow italic synthesis for fonts without an italic face, and align task checkboxes with the first text line in tight and loose lists.

  Omit whitespace-only children in table structural elements to keep generated HTML valid.

- Updated dependencies [fba214a]
- Updated dependencies [fba214a]
- Updated dependencies [fba214a]
  - @fluxdown/react-base-plugins@0.11.3
  - @fluxdown/react-plugins@0.12.3
  - @fluxdown/react-base@0.14.3

## 0.14.3

### Patch Changes

- a6380c3: Move documentation links and package homepages to https://fluxdown.dev/.
- 65f128e: Require a current-clock reader for custom smooth tickers and provide the shared implementation on BaseSmoothTicker. Keep deterministic ticker fixtures on the same arrival and frame clock.
- Updated dependencies [a6380c3]
  - @fluxdown/react-base@0.14.2
  - @fluxdown/react-base-plugins@0.11.2
  - @fluxdown/react-plugins@0.12.2
  - @fluxdown/utils@0.7.3

## 0.14.2

### Patch Changes

- 0889ca7: Clarify streaming Markdown package descriptions and keywords, and link each package to its framework's documentation.
- 0889ca7: Include React DOM plugin configuration types from the public type entry so isolated consumers can configure plugins such as `slot-code-header` without importing an unrelated plugin entry.

## 0.14.1

### Patch Changes

- 8691710: Rename lite plugin presets consistently, expose native theme types from the plugins package, and refine documentation, locale preferences, navigation, and renderer comparisons.
- Updated dependencies [8691710]
- Updated dependencies [8691710]
  - @fluxdown/react-plugins@0.12.0
  - @fluxdown/react-base@0.14.1
  - @fluxdown/react-base-plugins@0.11.1

## 0.14.0

### Minor Changes

- 9f08ddc: Separate platform-independent React rendering and base plugins from DOM slots, themes, and preset packs. Replace @fluxdown/react-presets with @fluxdown/react-base-plugins and @fluxdown/react-plugins, add @fluxdown/react-base and @fluxdown/react-hooks, and rename @fluxdown/core-presets to @fluxdown/core-plugins. Retain the full, lite, and raw Fluxdown entries.

### Patch Changes

- Updated dependencies [9f08ddc]
  - @fluxdown/utils@0.7.1
  - @fluxdown/react-base@0.14.0
  - @fluxdown/react-base-plugins@0.11.0
  - @fluxdown/react-plugins@0.11.0

## 0.13.0

### Minor Changes

- 2bb482d: Add CjkPlugin and headless CjkRemarkPlugin for CJK emphasis, strikethrough, and autolink punctuation boundaries. Enable CJK parsing in the Full preset, retain explicit installation in Lite and Raw, and preserve strikethrough configuration and literal link targets.
- 2625a56: Add the lazy CodePelePlugin to render Mermaid diagrams and mindmaps as themed SVG without DOM or canvas measurement. The full preset includes it by default; lite consumers can import it separately. Code blocks use native Mermaid syntax, show source while loading, and retain the last valid diagram during incomplete edits.

### Patch Changes

- 1df885d: Add EmojiRemarkPlugin and EmojiPlugin to convert GitHub emoji shortcodes to Unicode emoji. Enable EmojiPlugin in Full while preserving unknown shortcodes and code literals. Lite and Core can opt in.
- 9170bab: Move core preset imports to `@fluxdown/core-presets/presets/<type>` and individual plugin imports to `@fluxdown/core-presets/plugins/<type>/<name>`. The previous `/mapper`, `/remark`, `/rehype`, and `/repair` aggregate entry points are removed; import each plugin and its related types from its own subpath.
- Updated dependencies [2bb482d]
- Updated dependencies [1df885d]
- Updated dependencies [9170bab]
- Updated dependencies [2625a56]
  - @fluxdown/core-presets@0.11.0
  - @fluxdown/core@0.12.3
  - @fluxdown/react-presets@0.10.0

## 0.12.0

### Minor Changes

- 134f67b: Add raw, lite, and full React entry points with independently importable plugin packs. Split code highlighting into plain, Prism, and Shiki options, and formulas into source, lazy KaTeX, and lazy KaTeX with MathJax fallback. Export plugin pack types from react-presets/typings and replace the render/slot barrels with plugins/\* exports.

  Compose derived packs with pluginExtends and give later renderers precedence at equal priority, preserving slot composition and explicit disabling. Load only each entry's styles, and document aggregate plugins and bundle choices with live Lite and Full examples.

  Export PartialBy from @fluxdown/utils and reuse it for optional plugin props in the full and lite entries and prop comparison.

### Patch Changes

- Updated dependencies [134f67b]
  - @fluxdown/react-presets@0.9.0
  - @fluxdown/utils@0.7.0
  - @fluxdown/core@0.12.2
  - @fluxdown/core-presets@0.10.1
  - @fluxdown/types@0.10.1

## 0.11.0

### Minor Changes

- 9867aed: Add a chunk streaming effect that fades each incoming text batch in together, preserves existing content and natural wrapping, and respects reduced motion.
- aeaa05f: Use monotonic animation clocks and scale as the default streaming effect. Keep plugin configuration entries optional while declaring complete global configuration registries, and organize effect documentation with shared streaming previews.
- ea3f399: Add a suffix streaming effect with cursor and dot markers, extensible marker types, and support for code blocks and syntax highlighting.

### Patch Changes

- Updated dependencies [9867aed]
- Updated dependencies [aeaa05f]
- Updated dependencies [ea3f399]
  - @fluxdown/core-presets@0.10.0
  - @fluxdown/core@0.12.1
  - @fluxdown/react-presets@0.8.0
  - @fluxdown/types@0.10.0

## 0.10.0

### Minor Changes

- a8c6013: Add the `scale` streaming effect and its `Scale` mapper and `ScaleRenderPlugin` presets. Enable it with `streaming: { effect: 'scale' }`, customize it with `['scale', { duration, from, blur }]`, or combine it with other effects.

  Newly revealed characters grow and fade into place with a shrinking blur, preserving their animation progress across updates and remounts. Defaults are 200 milliseconds, an initial scale of 0, and a blur radius of 0.08 em. Existing content remains still, reduced-motion preferences disable the animation, and code, formulas, and replacement content keep their original rendering.

  Collapse completed scale words back into ordinary text on subsequent updates to keep the active render tree small.

- 4828c8c: Add `streaming.effect` for built-in effects, custom mapper plugins, configured tuples, and ordered combinations. Visual effects now default to disabled, including with `streaming={true}`. Enable the trailing fade with `effect: true` or `effect: 'shad'`, or configure it with `effect: ['shad', config]`.

  Remove `streaming.shad`; migrate its values to `effect`, using `['shad', config]` for configured fades. Export `EffectItem` from the merged `EffectConfigs` registry and resolve effect keys through the mapper presets. Preserve the supplied mapper order so composed effects run in the requested sequence.

  Move fade mask width into the Shad mapper configuration. Renderers consume the width from each shaded block, without requiring CSS variables on the Fluxdown root.

  Normalize mapper configuration into stable readable inputs. Export plain Config, derived Inputs, and mixed-value PluginConfig types; apply plugin metadata at the registry boundary. Mapper configuration can switch between plain values and readable closures without rebuilding the mapper. Convert external states with `toClosure` before supplying them as configuration.

  Add a type-only `/typings` entry for the core preset foundation types, and use a mask for the shad gradient so it composes with transformed content.

### Patch Changes

- Updated dependencies [a8c6013]
- Updated dependencies [4828c8c]
- Updated dependencies [4828c8c]
  - @fluxdown/core@0.12.0
  - @fluxdown/core-presets@0.9.0
  - @fluxdown/react-presets@0.7.0
  - stative@2.1.0
  - @fluxdown/types@0.9.0

## 0.9.1

### Patch Changes

- cd2389a: Improve the visual appearance of streaming text with a longer fading tail and smoother continuation. Require scheduler `idle` and `resume` members, with default implementations in `BaseSmoothScheduler`.
- Updated dependencies [cd2389a]
  - @fluxdown/core-presets@0.8.0
  - @fluxdown/core@0.11.2
  - @fluxdown/react-presets@0.6.9

## 0.9.0

### Minor Changes

- c8829f8: Accept a single plugin pack as well as an ordered array in `plugins`. Equivalent single-pack and array configurations share the existing prop comparison behavior.

## 0.8.2

### Patch Changes

- 0062bce: Render primitive children without redundant Fragment fibers while preserving grouping and keys for element, array, and portal outputs.
- Updated dependencies [d346cb1]
- Updated dependencies [9fbd532]
- Updated dependencies [c129be9]
- Updated dependencies [811e8ec]
- Updated dependencies [4147678]
- Updated dependencies [4434b3a]
- Updated dependencies [b6eea33]
- Updated dependencies [ecf42cf]
  - @fluxdown/core@0.11.1
  - stative@2.0.1
  - @fluxdown/core-presets@0.7.3
  - @fluxdown/react-presets@0.6.8

## 0.8.1

### Patch Changes

- Updated dependencies [6e5d714]
  - @fluxdown/core@0.11.0
  - @fluxdown/react-presets@0.6.7

## 0.8.0

### Minor Changes

- 0724e81: Add theme tokens for inline code, dividers, footnotes, and font smoothing while preserving the existing preset styles and shared-token defaults. Allow CSS values in shared font-weight tokens.
- 5bfdbd3: Allow plugin tuples to set `disabled: true` to opt out of individual presets or custom plugins. Disabled plugins and mappers are not constructed, and their existing state is cleaned up when configuration changes.

### Patch Changes

- Updated dependencies [5bfdbd3]
  - @fluxdown/types@0.8.0
  - @fluxdown/core@0.10.0
  - @fluxdown/core-presets@0.7.1
  - @fluxdown/react-presets@0.6.6

## 0.7.5

### Patch Changes

- 334446a: Skip repeated root-list reconciliation when Fluxdown passes an equivalent style object. Actual style and class changes, and reactive child-list publications, continue to update the rendered content.
- Updated dependencies [177889c]
- Updated dependencies [632914d]
- Updated dependencies [7c651f1]
- Updated dependencies [6658a55]
- Updated dependencies [632914d]
- Updated dependencies [f566cc2]
  - @fluxdown/types@0.7.2
  - stative@2.0.0
  - @fluxdown/core@0.9.0
  - @fluxdown/core-presets@0.7.0
  - @fluxdown/react-presets@0.6.5

## 0.7.4

### Patch Changes

- 3222507: Keep ordinary Markdown repairs enabled when streaming ends and only disable ending repairs. Explicit `build.repair` settings still take precedence.
- Updated dependencies [d595ca8]
- Updated dependencies [1f8bb14]
- Updated dependencies [470fb5b]
- Updated dependencies [6bf8f8a]
- Updated dependencies [5b391b4]
- Updated dependencies [559a259]
- Updated dependencies [f72e624]
- Updated dependencies [a37ab59]
- Updated dependencies [8e65595]
- Updated dependencies [0161ebf]
- Updated dependencies [468a453]
- Updated dependencies [dad697b]
- Updated dependencies [f627b35]
- Updated dependencies [ad93451]
  - stative@1.2.0
  - @fluxdown/core@0.8.2
  - @fluxdown/core-presets@0.6.5

## 0.7.3

### Patch Changes

- aa2a08f: Allow compatible internal dependency updates through caret version ranges instead
  of exact version pins. Future updates within those ranges can be installed without
  releasing unchanged dependent packages. Existing consumer lockfiles must still be
  updated to resolve newer dependency versions.
- Updated dependencies [aa2a08f]
  - @fluxdown/core@0.8.1
  - @fluxdown/core-presets@0.6.4
  - @fluxdown/react-presets@0.6.4
  - @fluxdown/types@0.7.1

## 0.7.2

### Patch Changes

- Updated dependencies [a4457b5]
- Updated dependencies [cb73ca0]
- Updated dependencies [30d41c4]
- Updated dependencies [7557794]
- Updated dependencies [8eb9b3f]
  - stative@1.1.1
  - @fluxdown/core-presets@0.6.3
  - @fluxdown/core@0.8.0
  - @fluxdown/types@0.7.0
  - @fluxdown/react-presets@0.6.3

## 0.7.1

### Patch Changes

- Updated dependencies [ad0c6a8]
  - @fluxdown/core@0.7.1
  - @fluxdown/core-presets@0.6.2
  - @fluxdown/react-presets@0.6.2

## 0.7.0

### Minor Changes

- cc66511: Preserve HTML containers across Markdown block boundaries and align chunking with native GFM table rows, including rows without pipes. Configure indented code and Setext headings through build options shared by the chunker and the default syntax policy. Explicit plugin settings override the policy without changing chunking.
- cc66511: Group smooth rendering, Shad fading, and ending syntax repairs under the `streaming` prop. Streaming defaults to false; `true` or an options object enables all three features unless overridden. Move `build.repairEnding` to `streaming.repairEnding` and enable repairs by default when ending repair is requested, while preserving explicit `build.repair` overrides.

  Rename `FluxdownConfig` to `BaseBuildConfig`.

- cc66511: Remove `typography.fontSize.lg` and `typography.fontSize.xl` from the public theme configuration. The default h3 and h4 sizes remain 1.25rem and 1.125rem; customize them through `heading.h3.fontSize` and `heading.h4.fontSize`.

### Patch Changes

- cc66511: Render footnote bodies by default and keep references, backlinks, and labels aligned with sanitized IDs. React instances use hydration-safe footnote namespaces; headless consumers can set `build.idPrefix`. Correct the spelling of multiword ARIA attributes.
- Updated dependencies [cc66511]
- Updated dependencies [cc66511]
- Updated dependencies [cc66511]
- Updated dependencies [cc66511]
- Updated dependencies [cc66511]
- Updated dependencies [cc66511]
  - @fluxdown/core@0.7.0
  - @fluxdown/core-presets@0.6.1
  - @fluxdown/react-presets@0.6.1
  - stative@1.1.0
  - @fluxdown/types@0.6.1

## 0.6.0

### Minor Changes

- 1242fc4: Initial release with extensible Markdown rendering for streaming content, framework-independent processing, and React integrations with Shad tail shading and smooth rendering.

### Patch Changes

- Updated dependencies [1242fc4]
- Updated dependencies [1242fc4]
  - @fluxdown/core@0.6.0
  - @fluxdown/core-presets@0.6.0
  - @fluxdown/react-presets@0.6.0
  - @fluxdown/types@0.6.0
  - @fluxdown/utils@0.6.0
  - stative@1.0.2
