# @fluxdown/mdast

## 0.7.4

### Patch Changes

- feae5bf: Reduce the React bundle footprint, eliminate duplicate frontend runtime packages, and optimize streaming and cold-render hot paths across the React dependency chain without breaking the declarative `stative` architecture or public behavior.

  Inline the lightweight math micromark syntax extension, relax `@types/hast`, replace synchronous KaTeX prefix validation in `TexRepairPlugin` with a lightweight recursive-descent TeX validator, replace non-parser `mdast-util-from-markdown` decoding with `decodeMarkdownString` while externalizing `character-entities` in `@fluxdown/core`, and replace `rehype-raw` (`parse5` / `entities`) with an O(N) zero-allocation fast-path HAST HTML5 fragment parser.

  Provide zero-dependency lodash-aligned utilities in `@fluxdown/utils` and `stative` internals to remove `lodash-es` from runtime dependencies across the React chain. Optimize `stative` reactive state graph slots (`__stateNode`, `__closureContext`), root-node `settle()` fast paths, and `observeState` subscriptions in `@fluxdown/react-hooks`. Optimize `processMdast`, repair scheduling/source tracking, `TextChunker` section reuse, provider-level slot composition (`useComposedSlots`), `BlockReconciler` plugin ordering, `getReactProps`, and `FluxdownRaw` style memoization.

- Updated dependencies [feae5bf]
  - @fluxdown/utils@0.8.0

## 0.7.3

### Patch Changes

- a6380c3: Move documentation links and package homepages to https://fluxdown.dev/.
- Updated dependencies [a6380c3]
  - @fluxdown/utils@0.7.3

## 0.7.2

### Patch Changes

- Updated dependencies [134f67b]
  - @fluxdown/utils@0.7.0

## 0.7.1

### Patch Changes

- 811e8ec: Filter Markdown visitors by node type before allocating traversal context, and restrict HTML repairs and code metadata processing to their relevant nodes.
- c4ae73a: Reduce AST traversal bookkeeping and repeated allocations while preserving live mutation, traversal order, and tail traversal behavior.

## 0.7.0

### Minor Changes

- f566cc2: Add an optional structural-tail traversal scope to `processMdast`. Built-in repair plugins declare `scope: 'tail'` in their config. The repair kernel uses the final child path for pre-order, left-first traversal and falls back to the whole tree for other traversal orders.

  Plugin config takes precedence over repair call options. Subclasses that replace a built-in tail runner with a whole-tree repair should set `scope: 'tree'` in their config.

  Upgrade compatible micromark dependencies, including the GFM table edit-map performance fix.

## 0.6.1

### Patch Changes

- aa2a08f: Allow compatible internal dependency updates through caret version ranges instead
  of exact version pins. Future updates within those ranges can be installed without
  releasing unchanged dependent packages. Existing consumer lockfiles must still be
  updated to resolve newer dependency versions.

## 0.6.0

### Minor Changes

- 1242fc4: Initial release with extensible Markdown rendering for streaming content, framework-independent processing, and React integrations with Shad tail shading and smooth rendering.

### Patch Changes

- Updated dependencies [1242fc4]
  - @fluxdown/utils@0.6.0
