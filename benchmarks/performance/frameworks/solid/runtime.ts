import { Fluxdown } from '@fluxdown/solid';
import { FluxdownLite } from '@fluxdown/solid/lite';
import MarkdownToJsxSolid from 'markdown-to-jsx/solid';
import { NodeRenderer as MarkstreamSolid } from 'markstream-solid';
import remarkGfm from 'remark-gfm';
import { type Accessor, batch, createSignal, type JSX } from 'solid-js';
import { createComponent, render } from 'solid-js/web';
import { SolidMarkdown } from 'solid-markdown';

const REMARK_PLUGINS = [remarkGfm];

const STREAMING_CONFIG = { smooth: false, effect: false };

type SolidRenderFactory = (text: Accessor<string>, done: Accessor<boolean>) => JSX.Element;

const RENDERERS: Record<string, SolidRenderFactory> = {
  fluxdown: (text, done) =>
    createComponent(Fluxdown, {
      get text() {
        return text();
      },
      get streaming() {
        return done() ? false : STREAMING_CONFIG;
      },
    }),
  'fluxdown-lite': (text, done) =>
    createComponent(FluxdownLite, {
      get text() {
        return text();
      },
      get streaming() {
        return done() ? false : STREAMING_CONFIG;
      },
    }),
  'markstream-solid': (text, done) =>
    createComponent(MarkstreamSolid, {
      get content() {
        return text();
      },
      get final() {
        return done();
      },
      typewriter: false,
      fade: false,
      batchRendering: false,
      viewportPriority: false,
      renderCodeBlocksAsPre: true,
      showTooltips: false,
    }),
  'solid-markdown': (text) =>
    createComponent(SolidMarkdown, {
      renderingStrategy: 'reconcile',
      remarkPlugins: REMARK_PLUGINS,
      get children() {
        return text();
      },
    }),
  'markdown-to-jsx-solid': (text) =>
    (() => {
      const value = text();

      return createComponent(MarkdownToJsxSolid, {
        children: value,
      });
    }) as unknown as JSX.Element,
};

export const mountSolidAdapter = (id: string) => {
  const renderNode = RENDERERS[id];

  if (!renderNode) {
    throw new Error(`Unknown Solid benchmark adapter: ${id}`);
  }

  const container = document.createElement('div');

  document.body.append(container);

  const [text, setText] = createSignal('');

  const [done, setDone] = createSignal(false);

  const dispose = render(() => renderNode(text, done), container);

  return {
    container,
    update: (nextText: string, nextDone: boolean) => {
      batch(() => {
        setText(nextText);

        setDone(nextDone);
      });
    },
    destroy: () => {
      dispose();

      container.remove();
    },
  };
};
