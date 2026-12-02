import {
  type ComponentRef,
  createComponent,
  enableProdMode,
  provideZonelessChangeDetection,
} from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Markdown as ComarkMarkdown } from '@comark/angular';
import { Fluxdown } from '@fluxdown/angular';
import { FluxdownLite } from '@fluxdown/angular/lite';
import { NodeRenderer as MarkstreamAngular } from 'markstream-angular';
import { MarkdownComponent as NgxMarkdown, provideMarkdown } from 'ngx-markdown';

enableProdMode();

const STREAMING_CONFIG = { smooth: false, effect: false };

const flushMicrotasks = async (predicate?: () => boolean) => {
  for (let attempt = 0; attempt < 32; attempt += 1) {
    await Promise.resolve();

    if (predicate?.()) {
      return;
    }
  }
};

export const mountAngularAdapter = async (id: string) => {
  const providers =
    id === 'ngx-markdown'
      ? [provideZonelessChangeDetection(), ...provideMarkdown()]
      : [provideZonelessChangeDetection()];

  const appRef = await createApplication({ providers });

  const container = document.createElement('div');

  document.body.append(container);

  if (id === 'fluxdown' || id === 'fluxdown-lite') {
    const componentRef = createComponent(id === 'fluxdown' ? Fluxdown : FluxdownLite, {
      environmentInjector: appRef.injector,
      hostElement: container,
    });

    componentRef.setInput('text', '');

    componentRef.setInput('streaming', STREAMING_CONFIG);

    appRef.attachView(componentRef.hostView);

    appRef.tick();

    return {
      container,
      update: (text: string, done: boolean) => {
        componentRef.setInput('text', text);

        componentRef.setInput('streaming', done ? false : STREAMING_CONFIG);

        appRef.tick();
      },
      destroy: () => {
        componentRef.destroy();

        appRef.destroy();

        container.remove();
      },
    };
  }

  if (id === 'markstream-angular') {
    const componentRef = createComponent(MarkstreamAngular, {
      environmentInjector: appRef.injector,
      hostElement: container,
    });

    componentRef.setInput('content', '');

    componentRef.setInput('final', false);

    componentRef.setInput('typewriter', false);

    componentRef.setInput('fade', false);

    componentRef.setInput('batchRendering', false);

    componentRef.setInput('viewportPriority', false);

    componentRef.setInput('deferNodesUntilVisible', false);

    componentRef.setInput('smoothStreaming', false);

    componentRef.setInput('renderCodeBlocksAsPre', true);

    componentRef.setInput('showTooltips', false);

    appRef.attachView(componentRef.hostView);

    appRef.tick();

    return {
      container,
      update: (text: string, done: boolean) => {
        componentRef.setInput('content', text);

        componentRef.setInput('final', done);

        appRef.tick();
      },
      destroy: () => {
        componentRef.destroy();

        appRef.destroy();

        container.remove();
      },
    };
  }

  if (id === 'comark-angular') {
    const componentRef = createComponent(ComarkMarkdown, {
      environmentInjector: appRef.injector,
      hostElement: container,
    });

    componentRef.setInput('value', '');

    componentRef.setInput('streaming', true);

    appRef.attachView(componentRef.hostView);

    appRef.tick();

    await flushMicrotasks();

    appRef.tick();

    return {
      container,
      update: async (text: string, done: boolean) => {
        const previousDocument = componentRef.instance.document;

        componentRef.setInput('value', text);

        componentRef.setInput('streaming', !done);

        appRef.tick();

        await flushMicrotasks(() => componentRef.instance.document !== previousDocument);

        appRef.tick();
      },
      destroy: () => {
        componentRef.destroy();

        appRef.destroy();

        container.remove();
      },
    };
  }

  if (id === 'ngx-markdown') {
    const componentRef: ComponentRef<NgxMarkdown> = createComponent(NgxMarkdown, {
      environmentInjector: appRef.injector,
      hostElement: container,
    });

    let resolveReady: (() => void) | null = null;

    const subscription = componentRef.instance.ready.subscribe(() => {
      const callback = resolveReady;

      resolveReady = null;

      callback?.();
    });

    appRef.attachView(componentRef.hostView);

    appRef.tick();

    return {
      container,
      update: async (text: string) => {
        const readyPromise = new Promise<void>((resolve) => {
          resolveReady = resolve;
        });

        componentRef.setInput('data', text);

        appRef.tick();

        await readyPromise;
      },
      destroy: () => {
        subscription.unsubscribe();

        componentRef.destroy();

        appRef.destroy();

        container.remove();
      },
    };
  }

  appRef.destroy();

  container.remove();

  throw new Error(`Unknown Angular benchmark adapter: ${id}`);
};
