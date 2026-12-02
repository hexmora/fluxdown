import { Fluxdown } from '@fluxdown/svelte';
import { FluxdownLite } from '@fluxdown/svelte/lite';
import SvelteMarkdown from '@humanspeak/svelte-markdown';
import { flushSync, mount, unmount } from 'svelte';
import SvelteExmarkdown from 'svelte-exmarkdown';
import { gfmPlugin } from 'svelte-exmarkdown/gfm';
import { Streamdown as SvelteStreamdown } from 'svelte-streamdown';

const STREAMING_CONFIG = { smooth: false, effect: false };

const STREAMDOWN_ANIMATION = { enabled: false, animateOnMount: false };

const EXMARKDOWN_PLUGINS = [gfmPlugin()];

const createPropsState = (id) => {
  if (id === 'fluxdown' || id === 'fluxdown-lite') {
    const props = $state({
      text: '',
      streaming: STREAMING_CONFIG,
    });

    return {
      Component: id === 'fluxdown' ? Fluxdown : FluxdownLite,
      props,
      set: (text, done) => {
        props.text = text;

        props.streaming = done ? false : STREAMING_CONFIG;
      },
    };
  }

  if (id === 'svelte-streamdown') {
    const props = $state({
      content: '',
      static: false,
      parseIncompleteMarkdown: true,
      controls: false,
      animation: STREAMDOWN_ANIMATION,
    });

    return {
      Component: SvelteStreamdown,
      props,
      set: (text, done) => {
        props.content = text;

        props.static = done;

        props.parseIncompleteMarkdown = !done;
      },
    };
  }

  if (id === 'svelte-markdown') {
    const props = $state({
      source: '',
    });

    return {
      Component: SvelteMarkdown,
      props,
      set: (text) => {
        props.source = text;
      },
    };
  }

  if (id === 'svelte-exmarkdown') {
    const props = $state({
      md: '',
      plugins: EXMARKDOWN_PLUGINS,
    });

    return {
      Component: SvelteExmarkdown,
      props,
      set: (text) => {
        props.md = text;
      },
    };
  }

  throw new Error(`Unknown Svelte benchmark adapter: ${id}`);
};

export const mountSvelteAdapter = (id) => {
  const { Component, props, set } = createPropsState(id);

  const container = document.createElement('div');

  document.body.append(container);

  const instance = mount(Component, { target: container, props });

  return {
    container,
    update: (text, done) => {
      set(text, done);

      flushSync();
    },
    destroy: () => {
      unmount(instance);

      flushSync();

      container.remove();
    },
  };
};
