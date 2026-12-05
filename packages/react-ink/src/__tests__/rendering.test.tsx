import type { BlockquoteProps, CodeHeaderProps } from '@fluxdown/react-ink-plugins/base';

import { BaseSlotPlugin } from '@fluxdown/react-ink-plugins/base';
import { PRESET_LITE_PLUGINS } from '@fluxdown/react-ink-plugins/lite';
import { CodeShikiPlugin } from '@fluxdown/react-ink-plugins/plugins/code-shiki';
import { ElementRenderer } from '@fluxdown/react-ink-plugins/plugins/fallback';
import { Box, Text } from 'ink';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';

import type { FluxdownRef } from '../packs/full';

import { Fluxdown } from '../packs/full';
import { FluxdownLite } from '../packs/lite';
import { FluxdownRaw } from '../packs/raw';
import { renderInk, renderInkToString, stripAnsi } from './utils/render';

const flushAsync = async (ms = 80) => {
  await new Promise((resolve) => setTimeout(resolve, ms));
};

const CustomBlockquote = ({ Raw, ...props }: BlockquoteProps) => {
  return (
    <Box flexDirection="column">
      <Text>NOTE:</Text>
      {Raw ? <Raw {...props} /> : null}
    </Box>
  );
};

class CustomBlockquotePlugin extends BaseSlotPlugin<'Blockquote'> {
  static readonly key = 'slot-custom-blockquote';

  readonly Component = CustomBlockquote;

  readonly type = 'Blockquote';
}

const CustomCodeHeader = ({ Raw, ...props }: CodeHeaderProps) => {
  return Raw ? <Raw {...props} left="custom-lang" /> : null;
};

class CustomCodeHeaderPlugin extends BaseSlotPlugin<'CodeHeader'> {
  static readonly key = 'slot-custom-code-header';

  readonly Component = CustomCodeHeader;

  readonly type = 'CodeHeader';
}

describe('@fluxdown/react-ink rendering', () => {
  it('renders headings, paragraphs, emphasis, links, lists, blockquotes, rules, images, and tables', () => {
    const markdown = [
      '# Fluxdown Ink',
      '',
      'A paragraph with **bold**, *italic*, ~~deleted~~, `inlineCode`, and [Docs](https://fluxdown.dev).',
      '',
      '> Quoted insight',
      '',
      '- Bullet one',
      '- Bullet two',
      '',
      '1. First step',
      '2. Second step',
      '',
      '- [x] Done task',
      '- [ ] Pending task',
      '',
      '![Architecture diagram](https://fluxdown.dev/logo.svg)',
      '',
      '---',
      '',
      '| Renderer | Target |',
      '| -------- | ------ |',
      '| Ink | Terminal |',
    ].join('\n');

    const output = stripAnsi(renderInkToString(<FluxdownLite text={markdown} />, 90));

    expect(output).toContain('Fluxdown Ink');

    expect(output).toContain('bold');

    expect(output).toContain('italic');

    expect(output).toContain('deleted');

    expect(output).toContain('inlineCode');

    expect(output).toContain('Docs (https://fluxdown.dev)');

    expect(output).toContain('Quoted insight');

    expect(output).toContain('•');

    expect(output).toContain('Bullet one');

    expect(output).toContain('1.');

    expect(output).toContain('First step');

    expect(output).toContain('☑ Done task');

    expect(output).toContain('☐ Pending task');

    expect(output).toContain('▣ Architecture diagram');

    expect(output).toContain('Renderer');

    expect(output).toContain('Terminal');
  });

  it('strips unsafe HTML elements such as script and style in the element slot', () => {
    const output = stripAnsi(
      renderInkToString(
        <Box flexDirection="column">
          <Text>Safe text</Text>
          <ElementRenderer Raw={null} tagName="script">
            alert(1)
          </ElementRenderer>
          <ElementRenderer Raw={null} tagName="style">
            {'body{}'}
          </ElementRenderer>
        </Box>,
      ),
    );

    expect(output).toContain('Safe text');

    expect(output).not.toContain('alert(1)');

    expect(output).not.toContain('body{}');
  });

  it('keeps raw TeX in Lite and formats Unicode math, CJK, and Emoji in Full', () => {
    const markdown = 'Formula $E = mc^2$ and :rocket:\n\n$$\\sum_{i=1}^{n} \\frac{1}{i^2}$$';

    const liteOutput = stripAnsi(
      renderInkToString(<FluxdownLite build={{ tex: true }} text={markdown} />),
    );

    const fullOutput = stripAnsi(
      renderInkToString(<Fluxdown build={{ tex: true }} text={markdown} />),
    );

    expect(liteOutput).toContain('E = mc^2');

    expect(liteOutput).toContain(':rocket:');

    expect(fullOutput).toContain('E = mc²');

    expect(fullOutput).toContain('🚀');

    expect(fullOutput).toContain('∑ᵢ₌₁ⁿ 1/i²');
  });

  it('highlights fenced code blocks with Prism in Full and supports optional Shiki', async () => {
    const markdown = '```ts\nconst answer = 42;\n```';

    const prismInstance = renderInk(<Fluxdown text={markdown} />, 80);

    await flushAsync(120);

    await prismInstance.waitUntilRenderFlush();

    const prismPlain = prismInstance.lastPlainFrame();

    expect(prismPlain).toContain('ts');

    expect(prismPlain).toContain('const answer = 42;');

    prismInstance.cleanup();

    const shikiInstance = renderInk(<FluxdownLite plugins={CodeShikiPlugin} text={markdown} />, 80);

    await flushAsync(200);

    await shikiInstance.waitUntilRenderFlush();

    const shikiPlain = shikiInstance.lastPlainFrame();

    expect(shikiPlain).toContain('ts');

    expect(shikiPlain).toContain('const answer = 42;');

    shikiInstance.cleanup();
  });

  it('supports FluxdownRaw, custom slot overrides via Raw, themes, style, and ref', async () => {
    const ref = createRef<FluxdownRef>();

    const instance = renderInk(
      <FluxdownRaw
        plugins={[
          ...PRESET_LITE_PLUGINS,
          { slots: [CustomBlockquotePlugin, CustomCodeHeaderPlugin] },
        ]}
        ref={ref}
        style={{ paddingX: 1 }}
        text={'> Callout\n\n```js\nconst x = 1;\n```'}
        theme={['light', { tokens: { colors: { accent: '#005cc5' } } }]}
      />,
      80,
    );

    await instance.waitUntilRenderFlush();

    const plain = instance.lastPlainFrame();

    expect(plain).toContain('NOTE:');

    expect(plain).toContain('Callout');

    expect(plain).toContain('custom-lang');

    expect(ref.current).not.toBeNull();

    expect(ref.current?.value.value.length).toBeGreaterThan(0);

    instance.cleanup();
  });
});
