import type { ReactRenderParams } from '@fluxdown/react-base-plugins/base';

import { BaseReactRenderPlugin } from '@fluxdown/react-base-plugins/base';
import { act, render, waitFor } from '@testing-library/react';
import { startTransition, Suspense, useState } from 'react';

import { FluxdownBase } from '../packs';

class LinkRenderPlugin extends BaseReactRenderPlugin {
  static readonly key = 'test-link';

  match() {
    return true;
  }

  render({ getProps, node, renderChildren }: ReactRenderParams) {
    if (node.type === 'text') {
      return node.value;
    }

    if (node.type === 'element' && node.tagName === 'a') {
      return [String(getProps().href ?? ''), renderChildren()];
    }

    return renderChildren();
  }
}

test('updates property conversion independently of unchanged text and plugins', () => {
  const plugins = { renders: [LinkRenderPlugin] };
  const text = '[content](https://example.com)';

  const view = render(<FluxdownBase plugins={plugins} text={text} />);

  expect(view.container).toHaveTextContent(/^https:\/\/example\.comcontent$/);

  view.rerender(<FluxdownBase plugins={plugins} text={text} getProps={null} />);

  expect(view.container).toHaveTextContent(/^content$/);

  view.rerender(
    <FluxdownBase
      plugins={plugins}
      text={text}
      getProps={(node) => ({ href: `custom:${node?.tagName}:` })}
    />,
  );

  expect(view.container).toHaveTextContent(/^custom:a:content$/);

  view.rerender(<FluxdownBase plugins={plugins} text={text} />);

  expect(view.container).toHaveTextContent(/^https:\/\/example\.comcontent$/);
});

test('uses the latest property converter on the next content update', async () => {
  const plugins = { renders: [LinkRenderPlugin] };
  const text = '[content](https://example.com)';
  const first = jest.fn(() => ({ href: 'first:' }));
  const second = jest.fn(() => ({ href: 'second:' }));
  const view = render(<FluxdownBase plugins={plugins} text={text} getProps={first} />);

  expect(view.container).toHaveTextContent(/^first:content$/);

  view.rerender(<FluxdownBase plugins={plugins} text={text} getProps={second} />);

  expect(second).not.toHaveBeenCalled();

  view.rerender(
    <FluxdownBase plugins={plugins} text="[updated](https://example.com)" getProps={second} />,
  );

  await waitFor(() => {
    expect(view.container).toHaveTextContent(/^second:updated$/);
  });
});

test('uses the committed converter during a suspended transition and the final converter after rapid switches', async () => {
  const plugins = { renders: [LinkRenderPlugin] };
  const first = jest.fn(() => ({ href: 'first:' }));
  const abandoned = jest.fn(() => ({ href: 'abandoned:' }));
  const last = jest.fn(() => ({ href: 'last:' }));
  const attempted = jest.fn();
  const pending = new Promise<never>(() => {});

  function Gate({ index }: { index: number }) {
    if (index === 1) {
      attempted();

      throw pending;
    }

    return null;
  }

  let update: (index: number) => void = jest.fn();

  function Harness() {
    const [index, setIndex] = useState(0);
    update = setIndex;

    return (
      <Suspense fallback="pending">
        <FluxdownBase
          getProps={index === 0 ? first : index === 1 ? abandoned : last}
          plugins={plugins}
          text={`[content ${index}](https://example.com)`}
        />
        <Gate index={index} />
      </Suspense>
    );
  }

  const view = render(<Harness />);

  await act(async () => startTransition(() => update(1)));

  expect(attempted).toHaveBeenCalled();
  expect(view.container.textContent).toBe('first:content 0');
  expect(abandoned).not.toHaveBeenCalled();

  first.mockClear();

  for (let index = 2; index < 16; index += 1) {
    act(() => update(index));
  }

  expect(view.container.textContent).toBe('last:content 15');
  expect(first).not.toHaveBeenCalled();
  expect(abandoned).not.toHaveBeenCalled();
  expect(last).toHaveBeenCalled();
});
