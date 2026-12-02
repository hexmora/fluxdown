import { createHash } from 'node:crypto';

import type {
  PerformanceColdMetrics,
  PerformanceScenarioKey,
  PerformanceScenarioMeta,
  PerformanceStreamMetrics,
} from '../type';

const createSection = (index: number): string => {
  return `## Section ${index}: Distributed Architecture & Streaming Protocols

In modern **AI chat applications**, streaming Markdown requires both *incremental block stability* and ~~broken intermediate syntax~~ clean syntax repair. See [Fluxdown Docs](https://fluxdown.dev) and \`renderBlock(node)\` for details.

> Note: Keeping stable blocks immutable prevents unnecessary DOM churn during high-frequency token arrival.
> Nested emphasis like **_bold italic_** and inline \`code_span_${index}\` must remain consistent.

### Performance Comparison Table (${index})

| Engine | Strategy | Incremental | Repair | Latency |
| :--- | :--- | :---: | :---: | ---: |
| Engine A | Full AST reparse | No | Partial | 12.4 ms |
| Engine B | Block memoization | Yes | Regex | 3.1 ms |
| Engine C | Reactive state graph | Yes | AST-level | 1.2 ms |

### Implementation Checklist

- [x] Split incoming stream into sealed prefix and active tail
- [x] Compile only mutated sections with \`unified\` pipeline
  - Preserve **nested list** structure across chunks
  - Support \`inline.code()\` and [reference links](https://example.com/${index})
- [ ] Benchmark memory footprint under 500+ chunks

\`\`\`typescript
export function processChunk(buffer: string, index: number): string[] {
  const lines = buffer.split('\\n');
  return lines.filter((line) => line.trim().length > 0).map((line) => \`[\${index}] \${line}\`);
}
\`\`\`

`;
};

export const DOC_MEDIUM = [1, 2, 3, 4].map(createSection).join('\n');

export const DOC_LONG = Array.from({ length: 12 }, (_, index) => createSection(index + 1)).join(
  '\n',
);

export const DOC_MATH_HTML = `# Mathematical Optimization & Rich Formatting

Consider the objective function $f(x) = \\sum_{i=1}^{n} \\frac{w_i (x_i - \\mu_i)^2}{2\\sigma_i^2} + \\lambda \\|x\\|_1$ where $\\alpha > 0$ and $\\beta \\in \\mathbb{R}^d$.

For matrix factorization, the gradient step is:

$$
\\nabla_W \\mathcal{L}(W, H) = (WH - X)H^\\top + \\gamma W, \\quad \\text{with } \\eta_t = \\frac{\\eta_0}{\\sqrt{1 + t}}
$$

Using Pandoc syntax \\(\\int_0^\\infty e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}\\) and display form:

\\[
\\mathbf{A} = \\begin{pmatrix} a_{11} & a_{12} \\\\ a_{21} & a_{22} \\end{pmatrix}, \\quad \\det(\\mathbf{A}) = a_{11}a_{22} - a_{12}a_{21}
\\]

Here is some safe inline HTML: H<sub>2</sub>O and E = mc<sup>2</sup>.<br>

<details>
<summary>Expand derivation details</summary>

1. Apply chain rule to $\\mathcal{L}(W, H)$
2. Collect terms with $\\frac{\\partial}{\\partial W_{ij}} \\text{tr}(A^\\top W) = A_{ij}$
3. Verify convergence under **Lipschitz continuity** with constant $L > 0$.

</details>

Another paragraph with complex LaTeX: $\\lim_{n \\to \\infty} \\left(1 + \\frac{1}{n}\\right)^n = e$ and \\(\\binom{n}{k} = \\frac{n!}{k!(n-k)!}\\).

$$
\\mathcal{F}\\{g\\}(\\xi) = \\int_{-\\infty}^{\\infty} g(t) e^{-2\\pi i \\xi t} \\, dt
$$
`;

export const DOC_WARMUP = DOC_MEDIUM.slice(0, 600);

export interface BenchmarkScenario {
  key: PerformanceScenarioKey;

  document: string;

  chunkSize: number;

  chunks: string[];
}

interface MakeChunksParams {
  document: string;

  chunkSize: number;
}

export const makeChunks = ({ document, chunkSize }: MakeChunksParams): string[] => {
  const chunks: string[] = [];

  for (let offset = chunkSize; offset < document.length; offset += chunkSize) {
    chunks.push(document.slice(0, offset));
  }

  if (chunks[chunks.length - 1] !== document) {
    chunks.push(document);
  }

  return chunks;
};

export const PERFORMANCE_SCENARIOS: BenchmarkScenario[] = [
  {
    key: 'mediumStream',
    document: DOC_MEDIUM,
    chunkSize: 25,
    chunks: makeChunks({ document: DOC_MEDIUM, chunkSize: 25 }),
  },
  {
    key: 'longStream',
    document: DOC_LONG,
    chunkSize: 40,
    chunks: makeChunks({ document: DOC_LONG, chunkSize: 40 }),
  },
  {
    key: 'mathHtmlStream',
    document: DOC_MATH_HTML,
    chunkSize: 15,
    chunks: makeChunks({ document: DOC_MATH_HTML, chunkSize: 15 }),
  },
];

export const PERFORMANCE_SCENARIO_METAS: PerformanceScenarioMeta[] = PERFORMANCE_SCENARIOS.map(
  (scenario) => ({
    key: scenario.key,
    chars: scenario.document.length,
    chunks: scenario.chunks.length,
    chunkSize: scenario.chunkSize,
  }),
);

export const getCorpusSha256 = (): string => {
  const payload = JSON.stringify({
    scenarios: PERFORMANCE_SCENARIOS.map(({ key, chunkSize, document }) => ({
      key,
      chunkSize,
      document,
    })),
    coldLong: DOC_LONG,
  });

  return createHash('sha256').update(payload).digest('hex');
};

export const roundMs = (value: number): number => {
  return Math.round(value * 100) / 100;
};

export const percentile = (sorted: number[], ratio: number): number => {
  const index = Math.min(sorted.length - 1, Math.floor(sorted.length * ratio));

  return sorted[index] ?? 0;
};

export const medianValue = (values: number[]): number => {
  const sorted = [...values].toSorted((left, right) => left - right);

  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 1) {
    return sorted[middle] ?? 0;
  }

  return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
};

interface SummarizeStreamParams {
  totalMs: number;

  frameTimes: number[];
}

export const summarizeStreamRun = ({
  totalMs,
  frameTimes,
}: SummarizeStreamParams): PerformanceStreamMetrics => {
  const sorted = [...frameTimes].toSorted((left, right) => left - right);

  return {
    chunks: frameTimes.length,
    totalMs: roundMs(totalMs),
    meanMs: roundMs(totalMs / frameTimes.length),
    p50Ms: roundMs(percentile(sorted, 0.5)),
    p95Ms: roundMs(percentile(sorted, 0.95)),
    p99Ms: roundMs(percentile(sorted, 0.99)),
  };
};

export const aggregateStreamRounds = (
  runs: PerformanceStreamMetrics[],
): PerformanceStreamMetrics => {
  const sorted = [...runs].toSorted((left, right) => left.totalMs - right.totalMs);

  const pick = sorted[Math.floor(sorted.length / 2)] ?? runs[0];

  return {
    chunks: pick?.chunks ?? 0,
    totalMs: roundMs(medianValue(runs.map((item) => item.totalMs))),
    meanMs: roundMs(medianValue(runs.map((item) => item.meanMs))),
    p50Ms: roundMs(medianValue(runs.map((item) => item.p50Ms))),
    p95Ms: roundMs(medianValue(runs.map((item) => item.p95Ms))),
    p99Ms: roundMs(medianValue(runs.map((item) => item.p99Ms))),
  };
};

export const summarizeColdRun = (times: number[]): PerformanceColdMetrics => {
  const mean = times.reduce((total, value) => total + value, 0) / times.length;

  return {
    medianMs: roundMs(medianValue(times)),
    meanMs: roundMs(mean),
  };
};

export const aggregateColdRounds = (runs: PerformanceColdMetrics[]): PerformanceColdMetrics => {
  return {
    medianMs: roundMs(medianValue(runs.map((item) => item.medianMs))),
    meanMs: roundMs(medianValue(runs.map((item) => item.meanMs))),
  };
};
