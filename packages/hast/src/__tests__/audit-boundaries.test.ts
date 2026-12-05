import type { Element, Root, Text } from 'hast';

import {
  createHastProjection,
  getTextUnits,
  getTextWords,
  getTextWordStart,
  sizeOfHast,
  sliceHast,
} from '../index';

const text = (value: string): Text => ({ type: 'text', value });
const element = (tagName: string, ...children: Element['children']): Element => ({
  type: 'element',
  tagName,
  children,
  properties: {},
});
const root = (...children: Root['children']): Root => ({ type: 'root', children });
const fragment = (tree: Root | null | undefined) => {
  const child = tree?.children[0];

  return child?.type === 'text' ? child.value : null;
};

test.each([
  ['empty', [], 0],
  ['ASCII', ['A', 'z', ' '], 3],
  ['surrogate pair', ['🦊', 'x'], 2],
  ['lone surrogates', ['\ud83d', 'x', '\udc00'], 3],
  ['combining marks', ['e\u0301', 'x'], 2],
  ['emoji joiner', ['👩‍💻', 'x'], 2],
  ['regional indicators', ['🇬🇧', '🇫🇷', '🇨'], 3],
  ['CRLF', ['\r\n', 'a', '\r', '\r\n'], 4],
  ['Hangul', ['한', '글'], 2],
] as const)('boundary / graphemes / %s', (_name, units, length) => {
  const value = units.join('');
  const source = root(text(value));
  const projection = createHastProjection(source);

  expect([...getTextUnits(value)]).toEqual(units);
  expect(sizeOfHast(source)).toBe(length);
  expect(projection.length).toBe(length);

  for (let index = 0; index <= length; index += 1) {
    const expected = index < length ? units[index] : null;

    expect(fragment(sliceHast(source, index, index + 1))).toBe(expected);
    expect(fragment(projection.slice(index, index + 1)?.root)).toBe(expected);
  }
});

test.each([
  [0, 0],
  [0.8, 0.9],
  [1, 1],
  [2, 1],
  [Number.NaN, 5],
  [0, Number.NaN],
  [Infinity, Infinity],
  [-2, -1],
  [2, 3],
])('boundary / empty range / %s to %s', (start, end) => {
  const source = root(text('A🦊'));

  expect(sliceHast(source, start, end)).toBeNull();
  expect(createHastProjection(source).slice(start, end)).toBeNull();
});

test('boundary / empty tree and hidden content', () => {
  for (const source of [root(), root(element('template', text('hidden')), text(''))]) {
    expect(sizeOfHast(source)).toBe(0);
    expect(sliceHast(source, 0, Infinity)).toBeNull();
    expect(createHastProjection(source).full).toBeNull();
  }
});

test('boundary / deep tree', () => {
  let child = element('span', text('A🦊'));

  for (let index = 0; index < 8_000; index += 1) {
    child = element('span', child);
  }

  const source = root(child);
  expect(sizeOfHast(source)).toBe(2);
  expect(createHastProjection(source).slice(1, 2)?.length).toBe(1);
});

test('boundary / huge streaming prefixes and increasing indexed views', () => {
  const value = '👩‍💻é甲\r\n'.repeat(25_000);
  const source = root(text(value));
  const projection = createHastProjection(source);

  for (const end of [1, 4, 99, 4, 20_002, 100_000, 200_000]) {
    const expected =
      '👩‍💻é甲\r\n'.repeat(Math.min(25_000, Math.floor(end / 4))) +
      (end < 100_000 ? ['', '👩‍💻', '👩‍💻é', '👩‍💻é甲'][end % 4] : '');
    expect(sliceHast(source, 0, end)).toEqual(root(text(expected)));
    expect(projection.slice(0, end)?.root).toEqual(root(text(expected)));
  }

  expect(projection.length).toBe(100_000);
});

test('boundary / copies mutable HAST metadata', () => {
  const source = root({
    ...element('p', { ...text('hello'), data: { marker: ['text'] } as Text['data'] }),
    properties: { className: ['source'] },
  });
  source.data = { marker: ['root'] } as Root['data'];
  source.position = { start: { line: 1, column: 1 }, end: { line: 1, column: 6 } };

  for (const slice of [sliceHast(source, 0, 4), createHastProjection(source).full?.root]) {
    if (!slice || !slice.position || slice.children[0]?.type !== 'element') {
      throw new Error('Expected a copied HAST root with position and an element');
    }

    const child = slice.children[0];
    (child.properties.className as string[]).push('copied');
    const data = child.children[0]?.data as { marker: string[] };
    data.marker.push('copied');
    (slice.data as { marker: string[] }).marker.push('copied');
    slice.position.start.column = 99;
  }

  expect(source).toEqual({
    type: 'root',
    data: { marker: ['root'] },
    position: { start: { line: 1, column: 1 }, end: { line: 1, column: 6 } },
    children: [
      {
        type: 'element',
        tagName: 'p',
        properties: { className: ['source'] },
        children: [{ type: 'text', value: 'hello', data: { marker: ['text'] } }],
      },
    ],
  });
});

test.each([
  ['（下）', 2, 0],
  ['a（下）', 3, 0],
  ['word 中，（下一段）', 8, 7],
  ['hello word', 5, 5],
  ['a👩‍💻é', 2, 0],
  ['x\r\ny', 1, 1],
] as const)('boundary / word start / %s at %s', (value, index, expected) => {
  expect(getTextWordStart([...getTextUnits(value)], index)).toBe(expected);
});

test('boundary / long words keep all code units and split beside CJK punctuation', () => {
  const value = 'a'.repeat(80_000);
  expect([...getTextWords(`${value} 中文`, { mergeCjk: true })]).toEqual([value, ' ', '中文']);
});

test.each(['A\u0301🦊', 'A\r\nB', 'A\u200dB', 'ab👩‍💻'])(
  'boundary / ASCII prefix meets a nontrivial grapheme in %s',
  (value) => {
    const units = [...getTextUnits(value)];
    const source = root(text(value));

    for (let end = 1; end <= units.length; end += 1) {
      expect(fragment(sliceHast(source, 0, end))).toBe(units.slice(0, end).join(''));
    }
  },
);

test('boundary / seeded mixed graphemes match Intl and nested slice ranges', () => {
  const tokens = [
    'ABC',
    'z',
    '\r',
    '\n',
    '\r\n',
    '\u0600',
    '\u0301',
    '👩‍💻',
    '🇦',
    '🇧',
    '\u200d',
    '한',
    '漢',
    '\ud83d',
    '\udc00',
    '\u0000',
  ];
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  let state = 0x74c0de;

  for (let sample = 0; sample < 96; sample += 1) {
    let value = '';

    for (let index = 0; index < 12; index += 1) {
      state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
      value += tokens[(state >>> 16) % tokens.length];
    }

    const expected = Array.from(segmenter.segment(value), ({ segment }) => segment);
    const source = root(text(value));
    const projection = createHastProjection(source);

    expect(sizeOfHast(source)).toBe(expected.length);

    for (let end = 1; end <= expected.length; end += 1) {
      const start = Math.floor(end / 2);
      const slice = expected.slice(start, end).join('');

      expect(fragment(sliceHast(source, start, end))).toBe(slice);
      expect(fragment(projection.slice(0, end)?.slice(start, end)?.root)).toBe(slice);
    }
  }
});

test('cross / projection / a short slice cannot cache a partial subtree length', () => {
  const source = root(element('p', text('👩‍💻éxyz')), element('p', text('Z')));
  const projection = createHastProjection(source);

  expect(projection.slice(0, 1)?.length).toBe(1);
  expect(projection.length).toBe(6);
  expect(projection.slice(3, 6)?.length).toBe(3);
  expect(projection.slice(5, 6)?.root).toEqual(root(element('p', text('Z'))));
});

test('cross / words / handles CJK punctuation, ordinary words, whitespace and bounds', () => {
  expect(getTextWordStart([...getTextUnits('a（下）')], 3)).toBe(0);
  expect(getTextWordStart([...getTextUnits('first word')], 9)).toBe(6);
  expect([...getTextWords('a\u000bb')]).toEqual(['a', '\u000b', 'b']);
  expect(getTextWordStart([], 1)).toBe(0);
  expect(getTextWordStart(['a'], -1)).toBe(0);
  expect(getTextWordStart(['a'], 10)).toBe(1);
  expect(getTextWordStart(['a'], Number.NaN)).toBe(0);
});
