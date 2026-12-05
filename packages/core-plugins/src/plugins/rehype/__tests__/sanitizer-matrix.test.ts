import type { Element, Root } from 'hast';

import { unified } from 'unified';

import { MarkdownCompiler } from '../../../../../core/src/states/hast/block-compiler/exports';
import { CodeMetaRemarkPlugin } from '../../remark/code-meta';
import { SyntaxMathRemarkPlugin } from '../../remark/syntax-math';
import { RawParserRehypePlugin } from '../raw-parser';
import { SanitizerRehypePlugin, type SanitizerRehypePluginConfig } from '../sanitizer';

const elements = (root: Root): Element[] => {
  const result: Element[] = [];
  const pending = [...root.children];

  while (pending.length > 0) {
    const node = pending.pop();

    if (node?.type === 'element') {
      result.push(node);
      pending.push(...node.children);
    }
  }

  return result;
};

const parse = (source: string, config?: SanitizerRehypePluginConfig) => {
  const parser = unified().use(new RawParserRehypePlugin().plugin);
  const sanitizer = unified().use(new SanitizerRehypePlugin(config).plugin);
  const parsed = parser.runSync({ type: 'root', children: [{ type: 'raw', value: source }] });

  return elements(sanitizer.runSync(parsed));
};

const fixtureValue = 'audit-marker';
const raster = 'data:image/png;base64,AA==';

describe('inert sanitizer regression matrix', () => {
  const rejectedProtocols = ['javascript', 'vbscript', 'file', 'blob', 'unlisted'];
  const spellings = [
    ['plain', (scheme: string) => `${scheme}:`],
    ['uppercase', (scheme: string) => `${scheme.toUpperCase()}:`],
    ['leading whitespace', (scheme: string) => ` \t${scheme}:`],
    ['newline control', (scheme: string) => `${scheme.slice(0, 2)}\n${scheme.slice(2)}:`],
    ['numeric entity', (scheme: string) => `&#${scheme.charCodeAt(0)};${scheme.slice(1)}:`],
    ['named colon', (scheme: string) => `${scheme}&colon;`],
    ['hexadecimal control', (scheme: string) => `${scheme.slice(0, 2)}&#x09;${scheme.slice(2)}:`],
    ['leading C0', (scheme: string) => `&#x01;${scheme}:`],
  ] as const;

  test.each(
    rejectedProtocols.flatMap((scheme) =>
      spellings.map(([form, spell]) => ({
        scheme,
        form,
        value: spell(scheme) + fixtureValue,
      })),
    ),
  )('reject / scheme / $scheme / $form', ({ value }) => {
    const nodes = parse(`<a href="${value}">label</a><img src="${value}" alt="label">`);

    expect(nodes.find(({ tagName }) => tagName === 'a')?.properties).not.toHaveProperty('href');
    expect(nodes.find(({ tagName }) => tagName === 'img')?.properties).not.toHaveProperty('src');
  });

  test.each([
    'text/plain',
    'text/html',
    'application/octet-stream',
    'application/xhtml+xml',
    'image/svg+xml',
    'image/svg+xml-extra',
    'image/png-extra',
    '',
    'image/png;charset=utf-8',
    'image/png;base64x',
  ])('reject / MIME / %s', (mime) => {
    const [image] = parse(`<img src="data:${mime},AA==" alt="label">`);

    expect(image?.properties).not.toHaveProperty('src');
  });

  test.each([
    ['invalid base64', 'data:image/png;base64,not.base64'],
    ['missing encoding', 'data:image/png,AA'],
    ['extra padding', 'data:image/png;base64,AA==='],
    ['empty data', 'data:image/png;base64,'],
  ])('reject / MIME / %s', (_name, value) => {
    expect(parse(`<img src="${value}">`)[0]?.properties).not.toHaveProperty('src');
  });

  test.each([
    ['upper tag', '<SPAN ONCLICK="audit-marker">label</SPAN>', 'span', 'onClick'],
    ['nested', '<div><em><img onerror="audit-marker"></em>', 'img', 'onError'],
    ['odd spacing', '<span / onfocus = "audit-marker">label</span>', 'span', 'onFocus'],
    ['unterminated inner attribute', '<p><span title="unfinished', 'p', 'title'],
    ['event in permissive fallback', '<span onload="audit-marker">label</span>', 'span', 'onLoad'],
    [
      'srcdoc in permissive fallback',
      '<iframe srcdoc="audit-marker"></iframe>',
      'iframe',
      'srcDoc',
    ],
    ['iframe data', `<iframe src="${raster}"></iframe>`, 'iframe', 'src'],
    ['audio data', `<audio src="${raster}"></audio>`, 'audio', 'src'],
    ['link data', `<a href="${raster}">label</a>`, 'a', 'href'],
    [
      'source set',
      '<picture><source srcset="file:audit-marker 1x, /safe.png 2x"></picture>',
      'source',
      'srcSet',
    ],
    ['action URL', '<div action="file:audit-marker">label</div>', 'div', 'action'],
    ['SVG URL', '<svg><a xlink:href="file:audit-marker">label</a></svg>', 'a', 'xLinkHref'],
    ['MathML URL', '<math><mtext href="file:audit-marker">label</mtext></math>', 'mtext', 'href'],
  ])('reject / markup property / %s', (_name, source, tag, property) => {
    const config =
      _name.includes('fallback') || _name.includes('data') || _name.includes('URL')
        ? {
            allowedTags: [tag, 'svg', 'math'],
            allowedProtocols: ['data'],
            fallback: {
              tagNames: ['div', 'p', 'em', 'img', ...(tag === 'iframe' ? ['iframe'] : [])],
              attributes: { [tag]: [property, property.toLowerCase()] },
              protocols: {},
            },
          }
        : undefined;
    const node = parse(source, config).find(({ tagName }) => tagName === tag);

    expect(node).toBeDefined();
    expect(node?.properties).not.toHaveProperty(property);
    expect(node?.properties).not.toHaveProperty(property.toLowerCase());
  });

  test.each([
    'script',
    'style',
    'object',
    'embed',
    'base',
    'meta',
    'foreignObject',
    'annotation-xml',
    'animate',
  ])('reject / element / opt-in %s', (tag) => {
    const source = `<div><${tag}>audit-marker</${tag}></div>`;

    expect(
      parse(source, { allowedTags: [tag, tag.toLowerCase()] }).map((node) =>
        node.tagName.toLowerCase(),
      ),
    ).not.toContain(tag.toLowerCase());
  });

  test.each(['svg', 'math', 'iframe', 'form', 'template'])(
    'reject / element / default %s',
    (tag) => {
      expect(parse(`<${tag}>audit-marker</${tag}>`).map((node) => node.tagName)).not.toContain(tag);
    },
  );

  test.each([
    ['id', 'id'],
    ['name', 'name'],
    ['aria-labelledby', 'ariaLabelledBy'],
    ['aria-describedby', 'ariaDescribedBy'],
  ])('reject / unprefixed DOM identifier / %s', (attribute, property) => {
    const [node] = parse(`<a ${attribute}="audit-marker">label</a>`);

    expect([node?.properties[property]].flat()).toEqual(['user-content-audit-marker']);
  });

  test('reject / unprefixed DOM identifier / partial schema', () => {
    const [node] = parse('<a id="audit-marker" name="audit-marker">label</a>', {
      fallback: {
        tagNames: ['a'],
        attributes: { a: ['id', 'name'] },
        clobber: [],
        clobberPrefix: '',
      },
    });

    expect(node?.properties).toMatchObject({
      id: 'user-content-audit-marker',
      name: 'user-content-audit-marker',
    });
  });

  test.each([
    'https://example.invalid/page',
    'http://example.invalid/',
    'HTTPS://example.invalid/',
    'hTtPs://example.invalid/',
    ' \thttps://example.invalid/ ',
    'ht\ttps://example.invalid/',
    'mailto:example@example.invalid',
    'irc:room',
    'ircs:room',
    'xmpp:user@example.invalid',
    '/docs/one:two',
    './a:b',
    '../docs',
    '#section:two',
    '?tab=a:b',
    'plain-file.md',
    '//example.invalid/path',
    '/a?b=1&amp;c=2',
    'https&colon;//example.invalid/',
    'first:note',
    'FIRST:note',
    'https://example.invalid/?q=&amp;colon;',
  ])('retain / links / %s', (url) => {
    const expected = url.replaceAll('&amp;', '&').replace('https&colon;', 'https:');
    const [link] = parse(`<a href="${url}" title="Label">label</a>`, {
      allowedProtocols: ['first'],
    });

    expect(link?.properties).toMatchObject({ href: expected, title: 'Label' });
  });

  test.each(['png', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'x-icon', 'vnd.microsoft.icon', 'PNG'])(
    'retain / raster MIME / %s',
    (mime) => {
      const value = `data:image/${mime};base64,AA==`;

      expect(parse(`<img src="${value}" alt="Label">`)[0]?.properties).toMatchObject({
        src: value,
        alt: 'Label',
      });
    },
  );

  test.each([
    ['formatting', '<div><strong>label</strong><em>tail</em></div>', ['div', 'strong', 'em']],
    ['unclosed formatting', '<div><em>label', ['div', 'em']],
    ['mismatched closing', '<div><b>label</em></div>', ['div', 'b']],
    [
      'image sources',
      '<picture><source srcset="/a.png 1x, /b.png 2x"><img src="/a.png"></picture>',
      ['picture', 'source', 'img'],
    ],
    ['safe SVG with opt-in', '<svg><circle r="2" /></svg>', ['svg', 'circle']],
    ['safe MathML with opt-in', '<math><mi>x</mi></math>', ['math', 'mi']],
  ] as const)('retain / safe markup / %s', (_name, source, tags) => {
    const nodes = parse(source, { allowedTags: ['svg', 'circle', 'math', 'mi'] });

    expect(nodes.map(({ tagName }) => tagName)).toEqual(expect.arrayContaining(tags));

    if (_name === 'image sources') {
      expect(nodes.find(({ tagName }) => tagName === 'source')?.properties.srcSet).toBe(
        '/a.png 1x, /b.png 2x',
      );
    }
  });

  test('retain / Markdown links, code metadata and math', () => {
    const tree = MarkdownCompiler.build({
      text: '# Heading\n\n[link](/safe) and `<i>` and $1+1$.\n\n```ts title=Demo\nconst a = 1;\n```',
      remarks: [new SyntaxMathRemarkPlugin(), new CodeMetaRemarkPlugin()],
      rehypes: [new RawParserRehypePlugin(), new SanitizerRehypePlugin()],
    });
    const nodes = elements(tree);

    expect(nodes.find(({ tagName }) => tagName === 'h1')).toBeDefined();
    expect(nodes.find(({ tagName }) => tagName === 'a')?.properties.href).toBe('/safe');
    expect(nodes.filter(({ tagName }) => tagName === 'code')).toHaveLength(2);
    expect(nodes.some(({ properties }) => properties.dataMeta === 'title=Demo')).toBe(true);
    expect(nodes.some(({ properties }) => properties.dataType === 'inline-math')).toBe(true);
  });
});

test.each(['javascript', 'vbscript', 'file'])(
  'reject / explicit active or local-file scheme / %s',
  (scheme) => {
    const [link] = parse(`<a href="${scheme}:audit-marker">label</a>`, {
      allowedProtocols: [scheme],
    });

    expect(link?.properties).not.toHaveProperty('href');
  },
);

test('reject / unlisted URL injected by default attribute configuration', () => {
  const [image] = parse('<img alt="label">', {
    fallback: { tagNames: ['img'], required: { img: { src: 'file:audit-marker' } } },
  });

  expect(image?.properties).not.toHaveProperty('src');
});

test('reject / data MIME in responsive source', () => {
  const source = parse(
    '<picture><source srcset="data:image/svg+xml;base64,AA== 1x, /safe.png 2x"></picture>',
  ).find(({ tagName }) => tagName === 'source');

  expect(source).toBeDefined();
  expect(source?.properties).not.toHaveProperty('srcSet');
});

test('retain / raster responsive source', () => {
  const value = `${raster} 1x, /safe.png 2x`;
  const source = parse(`<picture><source srcset="${value}"></picture>`).find(
    ({ tagName }) => tagName === 'source',
  );

  expect(source?.properties.srcSet).toBe(value);
});

test('retain / HTTP and relative URLs with a partial schema', () => {
  const nodes = parse('<a href="https://example.invalid/">label</a><img src="/safe.png">', {
    fallback: { tagNames: ['a', 'img'], attributes: { img: ['src'] } },
  });

  expect(nodes.find(({ tagName }) => tagName === 'a')?.properties.href).toBe(
    'https://example.invalid/',
  );
  expect(nodes.find(({ tagName }) => tagName === 'img')?.properties.src).toBe('/safe.png');
});
