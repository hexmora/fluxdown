<p align="center">
  <img src="./docs/assets/logo.png" alt="Fluxdown" width="480" />
</p>

# Fluxdown — Streaming Markdown for AI apps

[Website](https://fluxdown.dev/) · [Playground](https://fluxdown.dev/playground.html) · [Documentation](https://fluxdown.dev/guide/index.html) · [简体中文](./docs/README.zh-CN.md)

Fluxdown renders streaming Markdown for AI chat and live writing in React, Vue 3, Svelte 5, Angular, React Native, React Ink, React Lynx, Vue Lynx, SolidJS, Taro, and Uni App. Its shared core keeps content readable from unfinished syntax to the final response.

- **Smooth streaming.** Reveal incoming text gradually and handle unfinished links, emphasis, and code.
- **Less repeated work.** Block-level caching reuses stable content as the message grows.
- **Familiar Markdown.** Render GFM tables, task lists, strikethrough, and autolinks, with code highlighting and optional math.
- **Adaptable presentation.** Customize themes, replace components, or extend parsing and rendering with plugins.
- **A framework-independent core.** Share parsing, syntax repair, and reactive content blocks across frameworks, or build your own renderer.

## Get started

In a React 18 or 19 app:

```sh
pnpm add fluxdown
```

```tsx
import { Fluxdown } from "fluxdown";

type MessageProps = {
  text: string;
  isStreaming: boolean;
};

export function Message({ text, isStreaming }: MessageProps) {
  return <Fluxdown text={text} streaming={isStreaming} />;
}
```

Pass the **full message received so far** as `text`. Set `isStreaming` to `false` when generation finishes, is cancelled, or fails. For static content, omit `streaming`.

If your bundler does not load the styles automatically, add this to your app's global style entry:

```ts
import "fluxdown/styles.css";
```

See the quick starts for [React](https://fluxdown.dev/guide/react/quick-start.html), [Vue 3](https://fluxdown.dev/guide/vue/quick-start.html), [Svelte 5](https://fluxdown.dev/guide/svelte/quick-start.html), [Angular](https://fluxdown.dev/guide/angular/quick-start.html), [React Native](https://fluxdown.dev/guide/react-native/quick-start.html), [React Ink](https://fluxdown.dev/guide/react-ink/quick-start.html), [React Lynx](https://fluxdown.dev/guide/react-lynx/quick-start.html), [Vue Lynx](https://fluxdown.dev/guide/vue-lynx/quick-start.html), [SolidJS](https://fluxdown.dev/guide/solid/quick-start.html), [Taro React](https://fluxdown.dev/guide/taro/quick-start.html), and [Uni App](https://fluxdown.dev/guide/uni-app/quick-start.html) for more examples.

## Packages

| Package                                             | Use it for                                                          |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| [`fluxdown`](./packages/react)                      | Ready-to-use Markdown rendering in React.                           |
| [`@fluxdown/vue`](./packages/vue)                   | Ready-to-use Markdown rendering in Vue 3.                           |
| [`@fluxdown/svelte`](./packages/svelte)             | Ready-to-use Markdown rendering in Svelte 5.                        |
| [`@fluxdown/angular`](./packages/angular)           | Ready-to-use Markdown rendering in Angular.                         |
| [`@fluxdown/react-native`](./packages/react-native) | Ready-to-use Markdown rendering in React Native.                    |
| [`@fluxdown/react-ink`](./packages/react-ink)       | Ready-to-use Markdown rendering in React Ink terminals.             |
| [`@fluxdown/react-lynx`](./packages/react-lynx)     | Ready-to-use Markdown rendering in React Lynx.                      |
| [`@fluxdown/vue-lynx`](./packages/vue-lynx)         | Ready-to-use Markdown rendering in Vue Lynx.                        |
| [`@fluxdown/solid`](./packages/solid)               | Ready-to-use Markdown rendering in SolidJS.                         |
| [`@fluxdown/taro`](./packages/taro)                 | Ready-to-use Markdown rendering in Taro React.                      |
| [`@fluxdown/uni-app`](./packages/uni-app)           | Ready-to-use Markdown rendering in Uni App x Vapor.                 |
| [`@fluxdown/core`](./packages/core)                 | Parsing, repair, and reactive content blocks for a custom renderer. |
| [`stative`](./packages/stative)                     | Composable state and derived computations, also used by Core.       |

## Documentation

- [Meet Fluxdown](https://fluxdown.dev/guide/index.html) — explore streaming Markdown and choose a renderer.
- [Architecture](https://fluxdown.dev/guide/architecture.html) — understand the shared core and renderer layers.
- [Smoothing](https://fluxdown.dev/guide/common/streaming-effects/smoothing.html) — control the pace of incoming text.
- [Animation](https://fluxdown.dev/guide/common/streaming-effects/animation/index.html) — choose how new content appears.
- [Syntax repair](https://fluxdown.dev/guide/common/syntax-repair/index.html) — keep unfinished Markdown readable during streaming.
- [Plugin design](https://fluxdown.dev/guide/common/plugin-design.html) — extend content processing and rendering.
- [Side-by-side demo](https://fluxdown.dev/guide/common/features/renderers.html) — compare the same content across renderers.
- [Core](https://fluxdown.dev/guide/core/quick-start.html) — work with reactive content blocks directly.
- [Stative](https://fluxdown.dev/stative/getting-started.html) — create and compose state flows.

## Contributing

Bug reports, documentation improvements, and pull requests are welcome. Use [issues](https://github.com/hexmora/fluxdown/issues) to report bugs or discuss ideas. A minimal reproduction helps us investigate a problem.

See [CONTRIBUTING.md](./CONTRIBUTING.md) for development setup and pull request guidelines. Report vulnerabilities privately as described in [SECURITY.md](./SECURITY.md).

## Contributors

Thanks to everyone who contributes code, documentation, bug reports, and ideas.

[![Contributors](https://contrib.rocks/image?repo=hexmora/fluxdown)](https://github.com/hexmora/fluxdown/graphs/contributors)

## License

[MIT](./LICENSE)
