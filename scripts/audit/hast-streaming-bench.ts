import { performance } from 'node:perf_hooks';

import {
  createHastProjection,
  getTextWords,
  sizeOfHast,
  sliceHast,
} from '../../packages/hast/src/index.ts';
import { isEqual } from '../../packages/utils/src/compare.ts';

type Root = Parameters<typeof sliceHast>[0];

const text = (value: string) => ({ type: 'text' as const, value });
const root = (...children: Root['children']): Root => ({ type: 'root', children });

const makeDocument = (reverseKeys: boolean): Root => {
  const children: Root['children'] = [];

  for (let index = 0; index < 1_200; index += 1) {
    const id = `section-${index}`;
    const className = ['section', 'body'];
    const title = `Section ${index}`;
    const properties = reverseKeys ? { title, className, id } : { id, className, title };

    children.push({
      type: 'element',
      tagName: 'p',
      properties,
      children: [text(`Section ${index} · 你好 👩‍💻 é · ${'streaming markdown '.repeat(3)}`)],
    });
  }

  return root(...children);
};

const document = makeDocument(false);
const equivalent = makeDocument(true);
const shorter = root(...equivalent.children.slice(0, -1), text('different'));
const documentSize = sizeOfHast(document);
const ascii = root(text('streaming-markdown '.repeat(64_000)));
const unicode = root(text('a👩‍💻é甲 '.repeat(12_000)));
const projection = createHastProjection(document);
const asciiProjection = createHastProjection(ascii);
const unicodeProjection = createHastProjection(unicode);
const longWord = 'a'.repeat(12_000) + ' 中文';
const warmup = 3;
const samples = 9;
let checksum = 0;

const run = (name: string, iterations: number, operation: (index: number) => number) => {
  const batch = () => {
    const start = performance.now();

    for (let index = 0; index < iterations; index += 1) {
      checksum += operation(index);
    }

    return (performance.now() - start) / iterations;
  };

  for (let index = 0; index < warmup; index += 1) {
    batch();
  }

  const times = Array.from({ length: samples }, batch);
  const ordered = times.toSorted((left, right) => left - right);

  process.stdout.write(
    `${JSON.stringify({
      name,
      iterations,
      medianMs: ordered[Math.floor(samples / 2)],
      p90Ms: ordered[Math.ceil(samples * 0.9) - 1],
      samplesMs: times,
      checksum,
    })}\n`,
  );
};

process.stdout.write(
  `${JSON.stringify({
    node: process.version,
    v8: process.versions.v8,
    icu: process.versions.icu,
    platform: process.platform,
    arch: process.arch,
    warmup,
    samples,
    documentSize,
    asciiCodeUnits: ascii.children[0]?.type === 'text' && ascii.children[0].value.length,
    unicodeCodeUnits: unicode.children[0]?.type === 'text' && unicode.children[0].value.length,
  })}\n`,
);

run('size-large-document', 8, () => sizeOfHast(document));
run('words-long-text', 3, () => [...getTextWords(longWord, { mergeCjk: true })].length);
run(
  'slice-large-range',
  8,
  (index) =>
    sliceHast(document, documentSize - 10_000 - index * 67, documentSize - 11)?.children.length ??
    0,
);
run(
  'slice-streaming-ascii-prefix',
  80,
  (index) => sliceHast(ascii, 0, 30_000 + index * 47)?.children.length ?? 0,
);
run(
  'projection-cold-ascii-prefix',
  6,
  (index) => createHastProjection(ascii).slice(0, 8 + index)?.length ?? 0,
);
run(
  'projection-cold-unicode-prefix',
  30,
  (index) => createHastProjection(unicode).slice(0, 8 + index)?.length ?? 0,
);
run(
  'projection-warm-ascii-prefix',
  5_000,
  (index) => asciiProjection.slice(0, 30_000 + (index % 200) * 47)?.length ?? 0,
);
run(
  'projection-warm-unicode-prefix',
  5_000,
  (index) => unicodeProjection.slice(0, 100 + (index % 200) * 29)?.length ?? 0,
);
run(
  'projection-warm-document-prefix',
  45,
  (index) => projection.slice(0, 200 + index * 173)?.length ?? 0,
);
run('compare-reordered-properties', 90, () => Number(isEqual(document, equivalent)));
run('compare-late-difference', 90, () => Number(!isEqual(document, shorter)));
