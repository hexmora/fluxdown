# @fluxdown/react-hooks

## 0.2.2

### Patch Changes

- feae5bf: Reduce the React bundle footprint, eliminate duplicate frontend runtime packages, and optimize streaming and cold-render hot paths across the React dependency chain without breaking the declarative `stative` architecture or public behavior.

  Inline the lightweight math micromark syntax extension, relax `@types/hast`, replace synchronous KaTeX prefix validation in `TexRepairPlugin` with a lightweight recursive-descent TeX validator, replace non-parser `mdast-util-from-markdown` decoding with `decodeMarkdownString` while externalizing `character-entities` in `@fluxdown/core`, and replace `rehype-raw` (`parse5` / `entities`) with an O(N) zero-allocation fast-path HAST HTML5 fragment parser.

  Provide zero-dependency lodash-aligned utilities in `@fluxdown/utils` and `stative` internals to remove `lodash-es` from runtime dependencies across the React chain. Optimize `stative` reactive state graph slots (`__stateNode`, `__closureContext`), root-node `settle()` fast paths, and `observeState` subscriptions in `@fluxdown/react-hooks`. Optimize `processMdast`, repair scheduling/source tracking, `TextChunker` section reuse, provider-level slot composition (`useComposedSlots`), `BlockReconciler` plugin ordering, `getReactProps`, and `FluxdownRaw` style memoization.

- Updated dependencies [feae5bf]
  - @fluxdown/utils@0.8.0
  - stative@2.2.0

## 0.2.1

### Patch Changes

- a6380c3: Move documentation links and package homepages to https://fluxdown.dev/.
- Updated dependencies [a6380c3]
  - @fluxdown/utils@0.7.3
  - stative@2.1.1

## 0.2.0

### Minor Changes

- 9f08ddc: Separate platform-independent React rendering and base plugins from DOM slots, themes, and preset packs. Replace @fluxdown/react-presets with @fluxdown/react-base-plugins and @fluxdown/react-plugins, add @fluxdown/react-base and @fluxdown/react-hooks, and rename @fluxdown/core-presets to @fluxdown/core-plugins. Retain the full, lite, and raw Fluxdown entries.

### Patch Changes

- Updated dependencies [9f08ddc]
  - @fluxdown/utils@0.7.1
