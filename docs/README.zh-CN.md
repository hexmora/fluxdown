<p align="center">
  <img src="./assets/logo.png" alt="Fluxdown" width="480" />
</p>

# Fluxdown — 面向 AI 应用的流式 Markdown 渲染器

[文档站](https://fluxdown.dev/zh/index.html) · [在线体验](https://fluxdown.dev/zh/playground.html) · [文档](https://fluxdown.dev/zh/guide/index.html) · [English](../README.md)

Fluxdown 为 React、Vue 3、Svelte 5、Angular、React Native、React Ink、React Lynx、Vue Lynx、SolidJS、Taro 和 Uni App 应用提供流式 Markdown 渲染，适用于 AI 对话与实时写作。共享核心让内容从尚未完成的语法到最终回复都保持可读。

- **流畅的阅读体验。** 逐步展示新文本，让尚未完成的链接、强调和代码保持可读。
- **减少重复计算。** 以内容块为单位缓存结果，复用消息中已稳定的部分。
- **熟悉的 Markdown。** 支持 GFM 表格、任务列表、删除线、自动链接和代码高亮，也可按需启用公式。
- **灵活的呈现方式。** 定制主题、替换组件，或通过插件扩展解析与渲染。
- **框架无关的核心。** 在不同框架间共享解析、语法修复和响应式内容块，或为自己的界面构建渲染器。

## 快速上手

在 React 18 或 19 应用中安装：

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

将**截至目前收到的完整消息**传给 `text`。生成完成、取消或失败时，将 `isStreaming` 设为 `false`。渲染静态内容时可省略 `streaming`。

如果打包工具没有自动加载样式，请在应用的全局样式入口中添加：

```ts
import "fluxdown/styles.css";
```

更多示例见 [React](https://fluxdown.dev/zh/guide/react/quick-start.html)、[Vue 3](https://fluxdown.dev/zh/guide/vue/quick-start.html)、[Svelte 5](https://fluxdown.dev/zh/guide/svelte/quick-start.html)、[Angular](https://fluxdown.dev/zh/guide/angular/quick-start.html)、[React Native](https://fluxdown.dev/zh/guide/react-native/quick-start.html)、[React Ink](https://fluxdown.dev/zh/guide/react-ink/quick-start.html)、[React Lynx](https://fluxdown.dev/zh/guide/react-lynx/quick-start.html)、[Vue Lynx](https://fluxdown.dev/zh/guide/vue-lynx/quick-start.html)、[SolidJS](https://fluxdown.dev/zh/guide/solid/quick-start.html)、[Taro React](https://fluxdown.dev/zh/guide/taro/quick-start.html) 或 [Uni App](https://fluxdown.dev/zh/guide/uni-app/quick-start.html) 的快速上手文档。

## 包

| 包                                                   | 用途                                             |
| ---------------------------------------------------- | ------------------------------------------------ |
| [`fluxdown`](../packages/react/docs/README.zh-CN.md) | 开箱即用的 React Markdown 渲染组件。             |
| [`@fluxdown/vue`](../packages/vue)                   | 开箱即用的 Vue 3 Markdown 渲染组件。             |
| [`@fluxdown/svelte`](../packages/svelte)             | 开箱即用的 Svelte 5 Markdown 渲染组件。          |
| [`@fluxdown/angular`](../packages/angular)           | 开箱即用的 Angular Markdown 渲染组件。           |
| [`@fluxdown/react-native`](../packages/react-native) | 开箱即用的 React Native Markdown 渲染组件。      |
| [`@fluxdown/react-ink`](../packages/react-ink)       | 开箱即用的 React Ink 终端 Markdown 渲染组件。    |
| [`@fluxdown/react-lynx`](../packages/react-lynx)     | 开箱即用的 React Lynx Markdown 渲染组件。        |
| [`@fluxdown/vue-lynx`](../packages/vue-lynx)         | 开箱即用的 Vue Lynx Markdown 渲染组件。          |
| [`@fluxdown/solid`](../packages/solid)               | 开箱即用的 SolidJS Markdown 渲染组件。           |
| [`@fluxdown/taro`](../packages/taro)                 | 开箱即用的 Taro React Markdown 渲染组件。        |
| [`@fluxdown/uni-app`](../packages/uni-app)           | 开箱即用的 Uni App x Vapor Markdown 渲染组件。   |
| [`@fluxdown/core`](../packages/core)                 | 为自定义渲染器提供解析、修复和响应式内容块。     |
| [`stative`](../packages/stative)                     | 可组合的状态与派生计算，也是 Core 的响应式基础。 |

## 文档

- [认识 Fluxdown](https://fluxdown.dev/zh/guide/index.html) — 了解流式 Markdown，选择适合的渲染库。
- [架构介绍](https://fluxdown.dev/zh/guide/architecture.html) — 了解共享核心与渲染层的分工。
- [平滑化](https://fluxdown.dev/zh/guide/common/streaming-effects/smoothing.html) — 调整新文本的显示节奏。
- [动画效果](https://fluxdown.dev/zh/guide/common/streaming-effects/animation/index.html) — 选择新内容的入场方式。
- [语法修复](https://fluxdown.dev/zh/guide/common/syntax-repair/index.html) — 让流式输出中的未完成 Markdown 保持可读。
- [插件设计](https://fluxdown.dev/zh/guide/common/plugin-design.html) — 扩展内容处理与渲染。
- [横向演示](https://fluxdown.dev/zh/guide/common/features/renderers.html) — 对比同一份内容在各渲染库中的呈现。
- [Core](https://fluxdown.dev/zh/guide/core/quick-start.html) — 直接处理响应式内容块。
- [Stative](https://fluxdown.dev/zh/stative/getting-started.html) — 创建和组合状态流。

## 参与贡献

欢迎报告问题、改进文档或提交 Pull Request。可以通过 [Issues](https://github.com/hexmora/fluxdown/issues) 报告缺陷或讨论想法。报告问题时，请尽量提供最小复现示例，帮助我们定位原因。

开发环境和 Pull Request 指南见 [CONTRIBUTING.md](../CONTRIBUTING.md)。安全漏洞请按 [SECURITY.md](../SECURITY.md) 中的说明私下报告。

## 贡献者

感谢所有贡献代码、文档、问题反馈和想法的人。

[![贡献者](https://contrib.rocks/image?repo=hexmora/fluxdown)](https://github.com/hexmora/fluxdown/graphs/contributors)

## 许可证

[MIT](../LICENSE)
