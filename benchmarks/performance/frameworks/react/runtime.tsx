import { XMarkdown } from '@ant-design/x-markdown';
import { FallbackPlugin } from '@fluxdown/react-plugins/plugins/fallback';
import { Fluxdown } from 'fluxdown';
import { FluxdownLite } from 'fluxdown/lite';
import { FluxdownRaw } from 'fluxdown/raw';
import MarkdownToJsx from 'markdown-to-jsx';
import MarkedReact from 'marked-react';
import React, { type ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Streamdown } from 'streamdown';

const REMARK_PLUGINS = [remarkGfm];

const STREAMING_CONFIG = { smooth: false, effect: false };

const LINK_SAFETY_DISABLED = { enabled: false };

type RenderFactory = (text: string, done: boolean) => ReactElement;

const RAW_PLUGINS = [FallbackPlugin];

const RENDERERS: Record<string, RenderFactory> = {
  fluxdown: (text, done) => <Fluxdown text={text} streaming={done ? false : STREAMING_CONFIG} />,
  'fluxdown-lite': (text, done) => (
    <FluxdownLite text={text} streaming={done ? false : STREAMING_CONFIG} />
  ),
  'fluxdown-raw': (text, done) => (
    <FluxdownRaw text={text} plugins={RAW_PLUGINS} streaming={done ? false : STREAMING_CONFIG} />
  ),
  streamdown: (text, done) => (
    <Streamdown
      mode={done ? 'static' : 'streaming'}
      isAnimating={!done}
      parseIncompleteMarkdown={!done}
      animated={false}
      controls={false}
      lineNumbers={false}
      linkSafety={LINK_SAFETY_DISABLED}
    >
      {text}
    </Streamdown>
  ),
  xmarkdown: (text, done) => (
    <XMarkdown
      content={text}
      streaming={{
        hasNextChunk: !done,
        incompleteMarkdown: 'complete',
        typewriter: false,
        enableAnimation: false,
      }}
    />
  ),
  'react-markdown': (text) => <ReactMarkdown remarkPlugins={REMARK_PLUGINS}>{text}</ReactMarkdown>,
  'markdown-to-jsx': (text) => <MarkdownToJsx>{text}</MarkdownToJsx>,
  'marked-react': (text) => <MarkedReact gfm>{text}</MarkedReact>,
};

export const mountReactAdapter = (id: string) => {
  const renderElement = RENDERERS[id];

  if (!renderElement) {
    throw new Error(`Unknown React benchmark adapter: ${id}`);
  }

  const container = document.createElement('div');

  document.body.append(container);

  const root = createRoot(container);

  return {
    container,
    update: (text: string, done: boolean) => {
      flushSync(() => {
        root.render(renderElement(text, done));
      });
    },
    destroy: () => {
      flushSync(() => {
        root.unmount();
      });

      container.remove();
    },
  };
};
