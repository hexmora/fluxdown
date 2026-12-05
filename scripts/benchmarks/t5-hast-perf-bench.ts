import type { Element, ElementContent, Root as HastRoot, RootContent, Text } from 'hast';
import type { BlockContent, Root as MdastRoot, Paragraph } from 'mdast';

import { execSync } from 'node:child_process';
import os from 'node:os';
import { performance } from 'node:perf_hooks';

import { SanitizerRehypePlugin } from '../../packages/core-plugins/src/plugins/rehype/sanitizer';
import {
  createHastProjection,
  getTextUnits,
  getTextWords,
  getTextWordStart,
  sizeOfHast,
  sliceHast,
} from '../../packages/hast/src';
import { processMdast } from '../../packages/mdast/src';
import { cloneDeep, isEqual } from '../../packages/utils/src';

const SEED = 20261206;

const createPrng = (seed: number) => {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const hText = (value: string): Text => ({ type: 'text', value });

const hEl = (
  tagName: string,
  children: ElementContent[] = [],
  properties: Record<string, unknown> = {},
): Element => ({
  type: 'element',
  tagName,
  properties: properties as Element['properties'],
  children,
});

const buildLargeHast = (blocks: number): HastRoot => {
  const rand = createPrng(SEED);
  const children: RootContent[] = [];

  for (let i = 0; i < blocks; i += 1) {
    const kind = i % 5;

    if (kind === 0) {
      children.push(
        hEl('p', [
          hText(`Paragraph ${i}: Streaming markdown rendering performance benchmark `),
          hEl('strong', [hText(`metric-${Math.floor(rand() * 1000)}`)]),
          hText(' with inline '),
          hEl('code', [hText(`const value_${i} = compute(a, b);`)], { className: ['language-ts'] }),
          hText(' and link '),
          hEl('a', [hText('docs')], { href: `https://example.com/p/${i}`, title: 'Docs' }),
          hText('.'),
        ]),
      );
    } else if (kind === 1) {
      children.push(
        hEl('p', [
          hText(`中文流式段落 ${i}：测试多字节 Unicode、emoji 👨‍👩‍👧‍👦 与组合字符 e\u0301 的切片性能。`),
          hEl('span', [hText(`x_${i} + y_${i}`)], {
            dataType: 'inline-math',
            className: ['formula'],
            style: 'color: #222',
          }),
        ]),
      );
    } else if (kind === 2) {
      children.push(
        hEl('pre', [
          hEl(
            'code',
            [
              hText(
                `function renderBlock_${i}(input: string): number {\n  return input.length * 2 + ${i};\n}\n`,
              ),
            ],
            { className: ['language-ts'], dataMeta: 'title="example.ts"' },
          ),
        ]),
      );
    } else if (kind === 3) {
      children.push(
        hEl('table', [
          hText('\n'),
          hEl('thead', [
            hText('\n'),
            hEl('tr', [hEl('th', [hText('ColA')]), hEl('th', [hText('ColB')])]),
          ]),
          hText('\n'),
          hEl('tbody', [
            hText('\n'),
            hEl('tr', [hEl('td', [hText(`row-${i}-a`)]), hEl('td', [hText(`值-${i}-b`)])]),
            hText('\n'),
            hEl('tr', [hEl('td', [hText(`row-${i}-c`)]), hEl('td', [])]),
          ]),
        ]),
      );
    } else {
      children.push(
        hEl('ul', [
          hEl('li', [hText(`Item ${i}.1 alpha beta gamma`)]),
          hEl('li', [
            hEl('em', [hText(`Item ${i}.2 delta epsilon`)]),
            hEl('img', [], { src: 'https://example.com/a.png', alt: 'pic' }),
          ]),
        ]),
      );
    }
  }

  return { type: 'root', children };
};

const buildMediumHast = (blocks: number): HastRoot => buildLargeHast(blocks);

const buildDeepHast = (depth: number): HastRoot => {
  let node: ElementContent = hText('Deeply nested leaf text with emoji 🙂 and 中文!');

  for (let i = 0; i < depth; i += 1) {
    node = hEl('div', [node], { dataDepth: i });
  }

  return { type: 'root', children: [node] };
};

const buildLargeMdast = (paragraphs: number): MdastRoot => {
  const children: BlockContent[] = [];

  for (let i = 0; i < paragraphs; i += 1) {
    const p: Paragraph = {
      type: 'paragraph',
      children: [
        { type: 'text', value: `Paragraph ${i} intro ` },
        {
          type: 'strong',
          children: [
            { type: 'text', value: `bold-${i}` },
            { type: 'emphasis', children: [{ type: 'text', value: `em-${i}` }] },
          ],
        },
        { type: 'inlineCode', value: `code_${i}` },
        { type: 'text', value: ` tail ${i}` },
      ],
    };

    children.push(p);
  }

  return { type: 'root', children };
};

interface BenchStats {
  name: string;
  samples: number;
  warmup: number;
  samplesMs: number[];
  iterationsPerSample: number;
  medianMs: number;
  meanMs: number;
  p95Ms: number;
  minMs: number;
  maxMs: number;
  opsPerSec: number;
}

const percentile = (sorted: number[], p: number): number => {
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));

  return sorted[idx]!;
};

const bench = (
  name: string,
  fn: () => unknown,
  {
    warmup = 5,
    samples = 15,
    iterationsPerSample = 1,
  }: { warmup?: number; samples?: number; iterationsPerSample?: number },
): BenchStats => {
  let sink: unknown;

  for (let w = 0; w < warmup; w += 1) {
    for (let i = 0; i < iterationsPerSample; i += 1) {
      sink = fn();
    }
  }

  const timings: number[] = [];

  for (let s = 0; s < samples; s += 1) {
    const t0 = performance.now();

    for (let i = 0; i < iterationsPerSample; i += 1) {
      sink = fn();
    }

    const dt = performance.now() - t0;
    timings.push(dt / iterationsPerSample);
  }

  if (sink === Symbol.for('never')) {
    process.stdout.write(String(sink));
  }

  const sorted = timings.toSorted((a, b) => a - b);
  const mean = sorted.reduce((acc, v) => acc + v, 0) / sorted.length;
  const median = percentile(sorted, 0.5);
  const p95 = percentile(sorted, 0.95);

  return {
    name,
    samples,
    warmup,
    samplesMs: timings,
    iterationsPerSample,
    medianMs: Number(median.toFixed(4)),
    meanMs: Number(mean.toFixed(4)),
    p95Ms: Number(p95.toFixed(4)),
    minMs: Number(sorted[0]!.toFixed(4)),
    maxMs: Number(sorted[sorted.length - 1]!.toFixed(4)),
    opsPerSec: Number((1000 / median).toFixed(1)),
  };
};

const main = () => {
  const jsonMode = process.argv.includes('--json');
  const gitSha = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();

  const largeDoc = buildLargeHast(400);
  const mediumDoc = buildMediumHast(80);
  const deepDoc = buildDeepHast(2000);
  const largeMdast = buildLargeMdast(500);

  const largeLen = sizeOfHast(largeDoc);
  const mediumLen = sizeOfHast(mediumDoc);

  // Precompute deterministic streaming prefix endpoints
  const prefixSteps = 200;
  const mediumPrefixes = Array.from({ length: prefixSteps }, (_, idx) =>
    Math.max(1, Math.floor(((idx + 1) / prefixSteps) * mediumLen)),
  );
  const largePrefixes = Array.from({ length: 300 }, (_, idx) =>
    Math.max(1, Math.floor(((idx + 1) / 300) * largeLen)),
  );
  const rand = createPrng(SEED + 1);
  const windowStarts = Array.from({ length: 200 }, () =>
    Math.floor(rand() * Math.max(1, largeLen - 150)),
  );

  // Build clones for isEqual benchmarks
  const equalLargeA = buildLargeHast(120);
  const equalLargeB = cloneDeep(equalLargeA);
  const shallowConfigsA = Array.from({ length: 500 }, (_, i) => ({
    blockCount: i,
    patches: [{ key: `k${i}`, range: [0, i + 1] }],
    flags: { footnote: true, math: true, table: true },
  }));
  const shallowConfigsB = cloneDeep(shallowConfigsA);

  const mapA = new Map<string, number>();
  const mapB = new Map<string, number>();
  for (let i = 0; i < 200; i += 1) {
    mapA.set(`key-${i}`, i);
    mapB.set(`key-${199 - i}`, 199 - i);
  }

  const setA = new Set(mapA.keys());
  const setB = new Set(mapB.keys());

  const longTextSample = Array.from(
    { length: 40 },
    (_, i) => `StreamingWordLongIdentifier_${i} 中文（测试段落${i}） 👩‍💻e\u0301 `,
  ).join('');
  const longUnits = [...getTextUnits(longTextSample)];

  const sanitizerPlugin = new SanitizerRehypePlugin();
  const sanitizeTransform = (sanitizerPlugin.plugin as () => (tree: HastRoot) => HastRoot)();

  const results: BenchStats[] = [
    bench('hast.sizeOfHast (400 blocks)', () => sizeOfHast(largeDoc), {
      warmup: 5,
      samples: 15,
      iterationsPerSample: 3,
    }),
    bench(
      'hast.sliceHast streaming 200 prefixes (80 blocks)',
      () => {
        let last: HastRoot | null = null;
        for (const end of mediumPrefixes) {
          last = sliceHast(mediumDoc, 0, end);
        }
        return last;
      },
      { warmup: 2, samples: 11, iterationsPerSample: 1 },
    ),
    bench(
      'hast.projection streaming 300 prefixes + .length (400 blocks)',
      () => {
        const proj = createHastProjection(largeDoc);
        let acc = 0;
        for (const end of largePrefixes) {
          const s = proj.slice(0, end);
          if (s) acc += s.length;
        }
        return acc;
      },
      { warmup: 2, samples: 11, iterationsPerSample: 1 },
    ),
    bench(
      'hast.projection 200 random mid-doc windows (400 blocks)',
      () => {
        const proj = createHastProjection(largeDoc);
        let acc = 0;
        for (const start of windowStarts) {
          const s = proj.slice(start, start + 120);
          if (s) acc += s.length;
        }
        return acc;
      },
      { warmup: 2, samples: 11, iterationsPerSample: 1 },
    ),
    bench(
      'hast.projection deep tree depth=2000 (20 slices)',
      () => {
        const proj = createHastProjection(deepDoc);
        let acc = 0;
        for (let i = 1; i <= 20; i += 1) {
          const s = proj.slice(0, i);
          if (s) acc += s.length;
        }
        return acc;
      },
      { warmup: 3, samples: 15, iterationsPerSample: 2 },
    ),
    bench(
      'hast.content getTextWords + getTextWordStart',
      () => {
        let count = 0;
        for (const w of getTextWords(longTextSample)) {
          count += w.length;
        }
        for (let i = 0; i < longUnits.length; i += 17) {
          count += getTextWordStart(longUnits, i);
        }
        return count;
      },
      { warmup: 5, samples: 15, iterationsPerSample: 5 },
    ),
    bench('utils.isEqual large HAST (120 blocks, equal)', () => isEqual(equalLargeA, equalLargeB), {
      warmup: 5,
      samples: 15,
      iterationsPerSample: 5,
    }),
    bench(
      'utils.isEqual shallow configs (500 pairs)',
      () => {
        let eqCount = 0;
        for (let i = 0; i < shallowConfigsA.length; i += 1) {
          if (isEqual(shallowConfigsA[i], shallowConfigsB[i])) eqCount += 1;
        }
        return eqCount;
      },
      { warmup: 5, samples: 15, iterationsPerSample: 10 },
    ),
    bench('utils.isEqual Map (200 string entries, reversed)', () => isEqual(mapA, mapB), {
      warmup: 5,
      samples: 15,
      iterationsPerSample: 5,
    }),
    bench('utils.isEqual Set (200 strings, reversed)', () => isEqual(setA, setB), {
      warmup: 5,
      samples: 15,
      iterationsPerSample: 5,
    }),
    bench('utils.cloneDeep large HAST (120 blocks)', () => cloneDeep(equalLargeA), {
      warmup: 5,
      samples: 15,
      iterationsPerSample: 3,
    }),
    bench(
      'mdast.processMdast pre+allows=text (500 paragraphs)',
      () => {
        let count = 0;
        processMdast({
          node: largeMdast,
          allows: 'text',
          runner: () => {
            count += 1;
          },
        });
        return count;
      },
      { warmup: 5, samples: 15, iterationsPerSample: 10 },
    ),
    bench(
      'mdast.processMdast post order (500 paragraphs)',
      () => {
        let count = 0;
        processMdast({
          node: largeMdast,
          order: 'post',
          runner: () => {
            count += 1;
          },
        });
        return count;
      },
      { warmup: 5, samples: 15, iterationsPerSample: 5 },
    ),
    bench('sanitizer.SanitizerRehypePlugin (400 blocks)', () => sanitizeTransform(largeDoc), {
      warmup: 3,
      samples: 11,
      iterationsPerSample: 1,
    }),
  ];

  const report = {
    gitSha,
    seed: SEED,
    docSizes: { largeLen, mediumLen },
    env: {
      node: process.version,
      v8: process.versions.v8,
      icu: process.versions.icu,
      platform: `${os.platform()} ${os.arch()} ${os.release()}`,
      cpu: os.cpus()[0]?.model ?? 'unknown',
    },
    results,
  };

  if (jsonMode) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return;
  }

  process.stdout.write(
    `=== T5 HAST / Utils / MDAST / Sanitizer Microbenchmarks (HEAD: ${gitSha}) ===\n`,
  );
  process.stdout.write(`Env: Node ${report.env.node}, ${report.env.cpu}, ${report.env.platform}\n`);
  process.stdout.write(
    `Seed: ${SEED} | Large doc: ${largeLen} units | Medium doc: ${mediumLen} units\n\n`,
  );
  for (const r of results) {
    process.stdout.write(
      `${r.name.padEnd(62)} median=${String(r.medianMs).padStart(8)}ms  p95=${String(r.p95Ms).padStart(8)}ms  ops/s=${String(r.opsPerSec).padStart(8)}\n`,
    );
  }
};

main();
