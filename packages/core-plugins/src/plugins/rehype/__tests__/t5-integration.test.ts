import type { Element, Root, RootContent } from 'hast';

import { unified } from 'unified';

import { RawParserRehypePlugin } from '../raw-parser';
import { SanitizerRehypePlugin, type SanitizerRehypePluginConfig } from '../sanitizer';

const text = (value: string) => ({ type: 'text' as const, value });
const root = (...children: RootContent[]): Root => ({ type: 'root', children });
const element = (
  tagName: string,
  properties: Element['properties'] = {},
  ...children: Element['children']
): Element => ({ type: 'element', tagName, properties, children });

const sanitize = (tree: Root, config?: SanitizerRehypePluginConfig) =>
  unified().use(new SanitizerRehypePlugin(config).plugin).runSync(tree);

const getProperties = (node?: RootContent) => (node?.type === 'element' ? node.properties : {});

test('cross / URL / inspects an encoded blocked scheme and preserves a literal relative link', () => {
  const result = sanitize(
    root(
      element('a', { href: 'javascript&colon;audit-marker' }, text('first')),
      element('a', { href: 'file&#58;audit-marker' }, text('second')),
      element('a', { href: 'filename&colon;appendix' }, text('relative')),
      element('a', { href: 'https://example.invalid/?part=&colon;' }, text('absolute')),
      element('a', { href: ' \thttps://example.invalid/ ' }, text('spelling')),
    ),
  );

  expect(result.children.map((node) => getProperties(node).href)).toEqual([
    undefined,
    undefined,
    'filename&colon;appendix',
    'https://example.invalid/?part=&colon;',
    ' \thttps://example.invalid/ ',
  ]);
});

test('cross / tags / matches blocked tags case-insensitively and preserves SVG spelling', () => {
  const result = sanitize(
    root(element('SCRIPT', {}, text('marker')), element('SVG', {}, element('linearGradient'))),
    { allowedTags: ['  SCRIPT  ', '  SVG  ', 'linearGradient'] },
  );

  expect(result.children).toEqual([element('SVG', {}, element('linearGradient'))]);
});

test('cross / comments / raw and direct paths handle the comment terminator', () => {
  const input = root({ type: 'raw', value: '<!-- note --!><em>after</em>' });
  const parsed = unified().use(new RawParserRehypePlugin().plugin).runSync(input);
  const result = sanitize(parsed);
  const direct = sanitize(root({ type: 'comment', value: 'note --!> tail' }), {
    fallback: { tagNames: ['em'], allowComments: true },
  });

  expect(result.children).toEqual([element('em', {}, text('after'))]);
  expect(direct.children).toEqual([{ type: 'comment', value: 'note ' }]);
});

test('cross / CSS / preserves grid, quoted text and safe siblings', () => {
  const style =
    'display: grid; font-family: "a/*b*/c"; position: fixed; color: red; background: url(/audit-marker); width: calc(100% - 2px)';
  const result = sanitize(root(element('span', { style })));

  expect(getProperties(result.children[0]).style).toBe(
    'display: grid; font-family: "a/*b*/c"; color: red; width: calc(100% - 2px)',
  );
});

test('cross / srcset / preserves embedded commas and rejects a mixed invalid set', () => {
  const valid = '/img,a.png 1x, /b.png 2x';
  const result = sanitize(
    root(
      element('source', { srcSet: valid }),
      element('source', { srcSet: '/ok.png 1x, file:audit-marker 2x' }),
      element('img', { src: 'data:image/png;base64,AB==' }),
    ),
  );

  expect(result.children.map((node) => getProperties(node))).toEqual([{ srcSet: valid }, {}, {}]);
});

test('cross / iframe / only a fallback can opt into an absolute HTTP(S) source', () => {
  const frames = root(
    element('iframe', {
      src: 'HTTPS://example.invalid/',
      srcDoc: 'audit-marker',
      onLoad: 'audit-marker',
      data: 'audit-marker',
    }),
    element('iframe', { src: 'data:image/png;base64,AA==' }),
    element('iframe', { src: '/relative' }),
  );

  expect(sanitize(frames, { allowedTags: ['iframe'] }).children).toEqual([]);

  const result = sanitize(frames, {
    fallback: {
      tagNames: ['iframe'],
      attributes: { iframe: ['src', 'srcDoc', 'onLoad', 'data'] },
    },
  });

  expect(result.children.map((node) => getProperties(node))).toEqual([
    { src: 'HTTPS://example.invalid/' },
    {},
    {},
  ]);
});

test('cross / clobber / prefixes required values and repairs generated footnote links', () => {
  const result = sanitize(
    root(
      element(
        'section',
        { dataFootnotes: true },
        element('h2', {}, text('label')),
        element('a', { href: '#entry', dataFootnoteRef: true, ariaLabelledBy: 'entry note' }),
      ),
    ),
    {
      fallback: {
        tagNames: ['section', 'h2', 'a'],
        attributes: {
          section: ['dataFootnotes'],
          a: ['href', 'dataFootnoteRef', 'ariaLabelledBy'],
        },
        clobber: [],
        clobberPrefix: 'safe-',
        required: { h2: { id: 'entry', name: 'safe-note' } },
      },
    },
  );

  const section = result.children[0] as Element;
  expect(section.children.map((node) => getProperties(node))).toEqual([
    { id: 'safe-entry', name: 'safe-note' },
    { href: '#safe-entry', dataFootnoteRef: true, ariaLabelledBy: 'safe-entry safe-note' },
  ]);
});

test('cross / configured URL attributes / checks a custom URL and a standard field', () => {
  const result = sanitize(
    root(element('span', { resourceUrl: 'fixture:label', manifest: 'fixture:label' })),
    {
      fallback: {
        tagNames: ['span'],
        attributes: { span: ['resourceUrl', 'manifest'] },
        protocols: { resourceUrl: ['https'] },
      },
    },
  );

  expect(getProperties(result.children[0])).toEqual({});
});

test('cross / configuration / normalizes valid extension names and drops invalid entries', () => {
  const result = sanitize(
    root(element('mark', {}, text('label')), element('a', { href: 'custom+app:label' })),
    {
      allowedTags: ['  MARK  ', '', '<invalid>', null as unknown as string],
      allowedProtocols: [' CUSTOM+APP: ', 'invalid scheme', 'data', null as unknown as string],
    },
  );

  expect(result.children).toEqual([
    element('mark', {}, text('label')),
    element('a', { href: 'custom+app:label' }),
  ]);
});
