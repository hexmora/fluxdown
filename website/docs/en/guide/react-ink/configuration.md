# Configuration - Fluxdown React Ink {#configuration}

Basic usage follows [React](../react/configuration.md). The table links to the full reference for each prop; Ink-specific `style` and `theme` defaults are covered below.

| Prop                                               | Type                           | Default and purpose                                                                   |
| -------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------- |
| [`text`](../react/configuration.md#text)           | `string`                       | Required. The complete current Markdown.                                              |
| [`streaming`](../react/configuration.md#streaming) | `boolean \| StreamingConfig`   | `false`. Ending repair, smoothing, and terminal effects.                              |
| [`build`](../react/configuration.md#build)         | `BaseBuildConfig`              | `{}`. Parsing features such as math and footnotes.                                    |
| [`theme`](../react/configuration.md#theme)         | `Theme`                        | `'dark'`. A preset or partial overrides; see the [styling guide](./customization.md). |
| [`plugins`](../react/configuration.md#plugins)     | `IPluginItem \| IPluginItem[]` | `[]`. Extends this platform's preset; required for Raw.                               |
| [`patches`](../react/configuration.md#patches)     | `IPatchItem<ReactNode>[]`      | `[]`. Inserts or replaces text with Ink components.                                   |
| [`style`](#style)                                  | `InkBoxStyle`                  | `undefined`. Ink `BoxProps` applied to the outer container `Box`.                     |
| [`ref`](../react/configuration.md#ref)             | `Ref<FluxdownRef>`             | `undefined`. A handle to reactive render output, not an Ink DOM element ref.          |

<details>
<summary>Imports</summary>

Import `BaseBuildConfig`, `StreamingConfig`, `FluxdownRef`, `InkBoxStyle`, and `Theme` from `@fluxdown/react-ink`, or theme types from `@fluxdown/react-ink-plugins/typings` and `IPluginItem` from `@fluxdown/react-base-plugins/typings`.

</details>

## style <span className="field-tag">Optional</span> {#style}

**Type:** `InkBoxStyle` (`Omit<BoxProps, 'children'>`)

**Default:** `undefined`

Props spread onto the outer Ink `Box` (`flexDirection="column"` by default). There is no `className` prop; use `style` for container layout and framing:

```tsx
<Fluxdown style={{ paddingX: 2, width: '100%' }} text={text} />
```

See the [styling guide](./customization.md) for colors, borders, and syntax palettes, and [slot plugins](./plugins/slot.md) to replace terminal components.
