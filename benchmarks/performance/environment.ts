import { JSDOM } from 'jsdom';

export interface BenchmarkDomHandle {
  dom: JSDOM;

  destroy: () => void;
}

const DOM_GLOBALS = [
  'window',
  'document',
  'navigator',
  'Document',
  'HTMLElement',
  'HTMLTemplateElement',
  'Element',
  'SVGElement',
  'Node',
  'CharacterData',
  'NodeFilter',
  'MutationObserver',
  'DOMParser',
  'DOMRect',
  'CustomEvent',
  'Event',
  'DocumentFragment',
  'Comment',
  'Text',
  'CSSStyleSheet',
  'getComputedStyle',
];

const matchMediaStub = (): MediaQueryList => {
  return {
    matches: false,
    media: '',
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  } as MediaQueryList;
};

export const installBenchmarkDom = (): BenchmarkDomHandle => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    url: 'https://benchmark.invalid/',
    pretendToBeVisual: true,
  });

  const windowRecord = dom.window as unknown as Record<string, unknown>;

  for (const name of DOM_GLOBALS) {
    const value = name === 'window' ? dom.window : windowRecord[name];

    if (value !== undefined) {
      Object.defineProperty(globalThis, name, {
        configurable: true,
        writable: true,
        value,
      });
    }
  }

  Object.defineProperty(globalThis, 'requestAnimationFrame', {
    configurable: true,
    writable: true,
    value: (callback: FrameRequestCallback) => setTimeout(() => callback(performance.now()), 16),
  });

  Object.defineProperty(globalThis, 'cancelAnimationFrame', {
    configurable: true,
    writable: true,
    value: (id: number) => clearTimeout(id),
  });

  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    writable: true,
    value: class ResizeObserverStub {
      observe() {}

      unobserve() {}

      disconnect() {}
    },
  });

  Object.defineProperty(globalThis, 'IntersectionObserver', {
    configurable: true,
    writable: true,
    value: class IntersectionObserverStub {
      observe() {}

      unobserve() {}

      disconnect() {}
    },
  });

  dom.window.matchMedia = matchMediaStub;

  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true,
    writable: true,
    value: matchMediaStub,
  });

  windowRecord.ResizeObserver = globalThis.ResizeObserver;

  windowRecord.IntersectionObserver = globalThis.IntersectionObserver;

  dom.window.HTMLElement.prototype.scrollTo = () => {};

  if (!dom.window.Element.prototype.scrollIntoView) {
    dom.window.Element.prototype.scrollIntoView = () => {};
  }

  return {
    dom,
    destroy: () => {
      dom.window.close();
    },
  };
};
