---
title: Streaming rendering - Fluxdown React Ink
description: Render streaming Markdown in React Ink terminal apps with Fluxdown. Connect accumulated text, configure terminal animation effects, and handle completion.
---

# Streaming rendering - Fluxdown React Ink {#streaming-content}

React Ink shares the same streaming pipeline as React. Pass the accumulated message to `text` and control `streaming` with your request state:

```tsx
import { Fluxdown } from '@fluxdown/react-ink';

type MessageProps = {
  text: string;
  pending: boolean;
};

export function Message({ text, pending }: MessageProps) {
  return <Fluxdown streaming={pending} text={text} />;
}
```

Always pass the complete text received so far. If your stream emits incremental deltas, append them in application state first.

## Smoothing and animation

`streaming={true}` enables ending repair, smooth output, and the `scale` effect. Because Node.js terminals do not provide `requestAnimationFrame`, Fluxdown automatically selects its interval ticker for smooth output. Pass an object to configure each piece separately:

```tsx
<Fluxdown
  streaming={
    pending && {
      repairEnding: true,
      smooth: true,
      effect: 'shad',
    }
  }
  text={text}
/>
```

Terminal slots support `scale`, `shad`, `chunk`, and `suffix`. Clocks, spring settings, and effect combinations follow the [shared streaming configuration](../react/configuration.md#streaming).

- `scale`: incoming characters brighten from muted background tones through an accent tint into foreground text.
- `shad`: trailing characters fade smoothly toward the terminal background.
- `chunk`: each incoming text fragment fades into full contrast as a group.
- `suffix`: a pulsing block cursor (`▌`) or dot (`●`) blinks at the end of the text.

## Finish or cancel

Set `streaming` to `false` when generation finishes, is cancelled, or fails. Fluxdown immediately displays all received content, clears trailing effects, and stops animation timers so your CLI process can exit cleanly.

[Side-by-side demo](../common/features/renderers.mdx): explore static and streaming output in React, Vue, Svelte, Angular, React Native, React Ink, React Lynx, Vue Lynx, Solid, Taro, and Uni App together.
