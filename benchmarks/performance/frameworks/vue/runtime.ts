import { VueMarkdown as CrazydosVueMarkdown } from '@crazydos/vue-markdown';
import { Fluxdown } from '@fluxdown/vue';
import { FluxdownLite } from '@fluxdown/vue/lite';
import MarkdownToJsxVue from 'markdown-to-jsx/vue';
import { MarkdownRender as MarkstreamVue } from 'markstream-vue';
import remarkGfm from 'remark-gfm';
import { createApp, defineComponent, h, nextTick, ref, type VNode } from 'vue';
import VueMarkdownRender from 'vue-markdown-render';

const REMARK_PLUGINS = [remarkGfm];

const STREAMING_CONFIG = { smooth: false, effect: false };

type VueRenderFactory = (text: string, done: boolean) => VNode;

const RENDERERS: Record<string, VueRenderFactory> = {
  fluxdown: (text, done) => h(Fluxdown, { text, streaming: done ? false : STREAMING_CONFIG }),
  'fluxdown-lite': (text, done) =>
    h(FluxdownLite, { text, streaming: done ? false : STREAMING_CONFIG }),
  'markstream-vue': (text, done) =>
    h(MarkstreamVue, {
      content: text,
      final: done,
      typewriter: false,
      fade: false,
      batchRendering: false,
      viewportPriority: false,
      renderCodeBlocksAsPre: true,
      showTooltips: false,
    }),
  'crazydos-vue-markdown': (text) =>
    h(CrazydosVueMarkdown, { markdown: text, remarkPlugins: REMARK_PLUGINS }),
  'vue-markdown-render': (text) => h(VueMarkdownRender, { source: text }),
  'markdown-to-jsx-vue': (text) => h(MarkdownToJsxVue, { children: text }),
};

export const mountVueAdapter = (id: string) => {
  const renderVNode = RENDERERS[id];

  if (!renderVNode) {
    throw new Error(`Unknown Vue benchmark adapter: ${id}`);
  }

  const container = document.createElement('div');

  document.body.append(container);

  const text = ref('');

  const done = ref(false);

  const Root = defineComponent({
    name: 'BenchmarkVueHost',
    setup() {
      return () => renderVNode(text.value, done.value);
    },
  });

  const app = createApp(Root);

  app.mount(container);

  return {
    container,
    update: async (nextText: string, nextDone: boolean) => {
      text.value = nextText;

      done.value = nextDone;

      await nextTick();
    },
    destroy: () => {
      app.unmount();

      container.remove();
    },
  };
};
