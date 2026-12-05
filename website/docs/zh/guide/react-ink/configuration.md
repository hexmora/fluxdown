# 自定义配置 - Fluxdown React Ink {#自定义配置}

基础配置与 [React](../react/configuration.md) 一致。下表链接到各属性的完整说明，并补充 Ink 特有的 `style` 与默认主题行为。

| 属性                                               | 类型                           | 默认值与用途                                                 |
| -------------------------------------------------- | ------------------------------ | ------------------------------------------------------------ |
| [`text`](../react/configuration.md#text)           | `string`                       | 必填。当前完整的 Markdown 文本。                             |
| [`streaming`](../react/configuration.md#streaming) | `boolean \| StreamingConfig`   | `false`。控制末尾修复、平滑输出与终端动效。                  |
| [`build`](../react/configuration.md#build)         | `BaseBuildConfig`              | `{}`。控制公式、脚注等解析开关。                             |
| [`theme`](../react/configuration.md#theme)         | `Theme`                        | `'dark'`。预设或局部覆写，见[样式指南](./customization.md)。 |
| [`plugins`](../react/configuration.md#plugins)     | `IPluginItem \| IPluginItem[]` | `[]`。扩展当前平台预设；Raw 版本必填。                       |
| [`patches`](../react/configuration.md#patches)     | `IPatchItem<ReactNode>[]`      | `[]`。在文本指定位置插入或替换为 Ink 组件。                  |
| [`style`](#style)                                  | `InkBoxStyle`                  | `undefined`。透传给外层 Ink `Box` 的布局与边框属性。         |
| [`ref`](../react/configuration.md#ref)             | `Ref<FluxdownRef>`             | `undefined`。指向响应式渲染输出的句柄，而非 Ink DOM 引用。   |

<details>
<summary>类型导入</summary>

从 `@fluxdown/react-ink` 导入 `BaseBuildConfig`、`StreamingConfig`、`FluxdownRef`、`InkBoxStyle` 和 `Theme`，也可以从 `@fluxdown/react-ink-plugins/typings` 导入主题类型，从 `@fluxdown/react-base-plugins/typings` 导入 `IPluginItem`。

</details>

## style <span className="field-tag">可选</span> {#style}

**类型：**`InkBoxStyle`（`Omit<BoxProps, 'children'>`）

**默认值：**`undefined`

透传到外层 Ink `Box`（默认 `flexDirection="column"`）。没有 `className` 属性，使用 `style` 控制容器宽度、内边距或边框：

```tsx
<Fluxdown style={{ paddingX: 2, width: '100%' }} text={text} />
```

内容配色、边框与语法高亮见[样式指南](./customization.md)，替换终端组件见 [Slot 插件](./plugins/slot.md)。
