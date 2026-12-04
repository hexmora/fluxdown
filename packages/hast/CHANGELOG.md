# @fluxdown/hast

## 0.7.3

### Patch Changes

- feae5bf: Reduce the React bundle footprint, eliminate duplicate frontend runtime packages, and optimize streaming and cold-render hot paths across the React dependency chain without breaking the declarative `stative` architecture or public behavior.

  Inline the lightweight math micromark syntax extension, relax `@types/hast`, replace synchronous KaTeX prefix validation in `TexRepairPlugin` with a lightweight recursive-descent TeX validator, replace non-parser `mdast-util-from-markdown` decoding with `decodeMarkdownString` while externalizing `character-entities` in `@fluxdown/core`, and replace `rehype-raw` (`parse5` / `entities`) with an O(N) zero-allocation fast-path HAST HTML5 fragment parser.

  Provide zero-dependency lodash-aligned utilities in `@fluxdown/utils` and `stative` internals to remove `lodash-es` from runtime dependencies across the React chain. Optimize `stative` reactive state graph slots (`__stateNode`, `__closureContext`), root-node `settle()` fast paths, and `observeState` subscriptions in `@fluxdown/react-hooks`. Optimize `processMdast`, repair scheduling/source tracking, `TextChunker` section reuse, provider-level slot composition (`useComposedSlots`), `BlockReconciler` plugin ordering, `getReactProps`, and `FluxdownRaw` style memoization.

- Updated dependencies [feae5bf]
  - @fluxdown/utils@0.8.0

## 0.7.2

### Patch Changes

- a6380c3: Move documentation links and package homepages to https://fluxdown.dev/.

## 0.7.1

### Patch Changes

- 8691710: Keep native streaming text on a stable baseline while measuring and drawing inline effects. Restore chunk fades through text color alpha and preserve inherited typography without platform-specific rendering branches.

  Keep active scale words and characters mounted when settled text is collapsed during streaming.

  Keep shad measurements attached to complete words and stable text positions as the active tail moves, preserving settled prefixes while layouts update.

## 0.7.0

### Minor Changes

- ad0c6a8: Preserve block boundaries for trailing list whitespace and reduce repeated work during streaming. Add an immutable HAST projection API to share grapheme indexes within a compiled revision, retain unchanged revision subscriptions, and limit cutoff and shading updates to active blocks while preserving dynamic animation behavior.

## 0.6.0

### Minor Changes

- 1242fc4: Initial release with extensible Markdown rendering for streaming content, framework-independent processing, and React integrations with Shad tail shading and smooth rendering.
