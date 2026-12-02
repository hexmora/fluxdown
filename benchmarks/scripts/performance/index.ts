import { parseArgs } from 'node:util';

import type { PerformanceBenchmarkSnapshot, PerformanceFramework } from '../../type';

import { runAngularPerformanceBenchmark } from '../../performance/frameworks/angular';
import { runReactPerformanceBenchmark } from '../../performance/frameworks/react';
import { runSolidPerformanceBenchmark } from '../../performance/frameworks/solid';
import { runSveltePerformanceBenchmark } from '../../performance/frameworks/svelte';
import { runVuePerformanceBenchmark } from '../../performance/frameworks/vue';

process.env.NODE_ENV = 'production';

const ALL_FRAMEWORKS: PerformanceFramework[] = ['react', 'vue', 'solid', 'svelte', 'angular'];

const formatKb = (bytes: number): string => {
  return `${(bytes / 1024).toFixed(2)} kB`;
};

const printSummary = (snapshot: PerformanceBenchmarkSnapshot) => {
  process.stdout.write(
    `\n=== ${snapshot.meta.framework.toUpperCase()} (${snapshot.meta.frameworkVersion}) ===\n`,
  );

  for (const library of snapshot.libraries) {
    const { bundle, coldFull, streaming } = library.metrics;

    process.stdout.write(
      `  ${library.name.padEnd(24)} | br ${formatKb(bundle.brotliBytes).padStart(9)} | long ${streaming.longStream.totalMs.toFixed(1).padStart(7)} ms (p95 ${streaming.longStream.p95Ms.toFixed(2).padStart(5)}) | med ${streaming.mediumStream.totalMs.toFixed(1).padStart(6)} ms | math ${streaming.mathHtmlStream.totalMs.toFixed(1).padStart(5)} ms | cold ${coldFull.medianMs.toFixed(2).padStart(6)} ms\n`,
    );
  }
};

const run = async () => {
  const { values } = parseArgs({
    options: {
      framework: { type: 'string', default: 'all' },
    },
  });

  const target = values.framework;

  const frameworks: PerformanceFramework[] =
    target === 'all' ? ALL_FRAMEWORKS : [target as PerformanceFramework];

  for (const framework of frameworks) {
    if (framework === 'react') {
      const snapshot = await runReactPerformanceBenchmark();

      printSummary(snapshot);
    } else if (framework === 'vue') {
      const snapshot = await runVuePerformanceBenchmark();

      printSummary(snapshot);
    } else if (framework === 'solid') {
      const snapshot = await runSolidPerformanceBenchmark();

      printSummary(snapshot);
    } else if (framework === 'svelte') {
      const snapshot = await runSveltePerformanceBenchmark();

      printSummary(snapshot);
    } else if (framework === 'angular') {
      const snapshot = await runAngularPerformanceBenchmark();

      printSummary(snapshot);
    }
  }
};

await run();
