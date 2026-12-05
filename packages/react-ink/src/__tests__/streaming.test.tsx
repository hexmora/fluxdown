import { describe, expect, it } from 'vitest';

import { FluxdownLite } from '../packs/lite';
import { renderInk } from './utils/render';

const flushAsync = async (ms = 60) => {
  await new Promise((resolve) => setTimeout(resolve, ms));
};

describe('@fluxdown/react-ink streaming', () => {
  it('repairs unfinished streaming Markdown and settles when streaming ends', async () => {
    const instance = renderInk(
      <FluxdownLite
        streaming={{ repairEnding: true, smooth: false, effect: false }}
        text="Streaming **bold text"
      />,
      80,
    );

    await instance.waitUntilRenderFlush();

    expect(instance.lastPlainFrame()).toContain('Streaming bold text');

    instance.rerender(<FluxdownLite streaming={false} text="Streaming **bold text** complete." />);

    await instance.waitUntilRenderFlush();

    expect(instance.lastPlainFrame()).toContain('Streaming bold text complete.');

    instance.cleanup();
  });

  it('renders scale, shad, chunk, and suffix streaming effects without Ink layout errors', async () => {
    const effects = [
      'scale',
      'shad',
      'chunk',
      ['suffix', { type: 'cursor' }],
      ['suffix', { type: 'dot' }],
    ] as const;

    for (const effect of effects) {
      const instance = renderInk(
        <FluxdownLite
          streaming={{
            repairEnding: true,
            smooth: false,
            effect: effect as 'scale' | 'shad' | 'chunk' | ['suffix', { type: 'cursor' | 'dot' }],
          }}
          text="Hello streaming terminal"
        />,
        80,
      );

      await flushAsync(40);

      await instance.waitUntilRenderFlush();

      const plain = instance.lastPlainFrame();

      expect(plain).toContain('Hello streaming terminal');

      if (Array.isArray(effect) && effect[1].type === 'cursor') {
        expect(plain).toContain('▌');
      }

      if (Array.isArray(effect) && effect[1].type === 'dot') {
        expect(plain).toContain('●');
      }

      instance.cleanup();
    }
  });

  it('advances smooth output over ticks in Node without requestAnimationFrame', async () => {
    const instance = renderInk(
      <FluxdownLite streaming={{ smooth: true, effect: false }} text="Initial" />,
      80,
    );

    await instance.waitUntilRenderFlush();

    instance.rerender(
      <FluxdownLite
        streaming={{ smooth: true, effect: false }}
        text="Initial paragraph extended with smooth streaming output."
      />,
    );

    await flushAsync(260);

    instance.rerender(
      <FluxdownLite
        streaming={false}
        text="Initial paragraph extended with smooth streaming output."
      />,
    );

    await instance.waitUntilRenderFlush();

    expect(instance.lastPlainFrame()).toContain(
      'Initial paragraph extended with smooth streaming output.',
    );

    instance.cleanup();
  });
});
