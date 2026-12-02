import type { Root, RootContent } from 'mdast';

import { fromMarkdown } from 'mdast-util-from-markdown';

import { decodeMarkdownString, decodeMarkdownText } from '../markdown-decode';

const SENTINEL = '\uE000';

const referenceDecode = (value: string): string => {
  const root = fromMarkdown(`${SENTINEL}${value}${SENTINEL}`);
  const pending: Array<Root | RootContent> = [root];
  const values: string[] = [];

  while (pending.length > 0) {
    const node = pending.pop();

    if (!node) {
      continue;
    }

    if (node.type === 'text') {
      values.push(node.value);
      continue;
    }

    if ('children' in node) {
      for (let index = node.children.length - 1; index >= 0; index -= 1) {
        const child = node.children[index];

        if (child) {
          pending.push(child);
        }
      }
    }
  }

  return values.join('').slice(SENTINEL.length, -SENTINEL.length);
};

describe('decodeMarkdownText', () => {
  test.each([
    'plain text',
    'a\nb',
    'a \nb',
    'a  \nb',
    'a   \n   b',
    'a\n   b',
    'a\n\tb',
    'a\t\nb',
    'a \t\nb',
    'a\\\nb',
    'a\\\\\nb',
    'a\\\\\\\nb',
    'a\\ \nb',
    'a\\  \nb',
    'a\n\nb',
    'a \n \nb',
    'a\n\t\n  b',
    'a\n   \nb',
    'a   \n\nb',
    '  a  ',
    '\na',
    'a\n',
    'a  \n',
    'a\r\nb',
    'a\rb',
    'a\0b',
    '\\*a\\* &amp; &#65; &#x41; &#0; &#x110000; &NotAnEntity;',
    '\\a \\! \\~ \\\\',
    '\\$100 + &copy; + &#128512;',
  ])('matches fromMarkdown decoding for %j', (input) => {
    expect(decodeMarkdownText(input)).toBe(referenceDecode(input));
  });
});

describe('decodeMarkdownString', () => {
  test('decodes escapes and named/numeric entities without DOM APIs', () => {
    expect(decodeMarkdownString('\\[a\\] &amp; &lt; &#65; &#x61; &#0; &unknown;')).toBe(
      '[a] & < A a \uFFFD &unknown;',
    );
  });
});
