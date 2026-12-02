import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { dirname, resolve } from 'node:path';

import type {
  PerformanceBenchmarkSnapshot,
  PerformanceBundleMetrics,
  PerformanceColdMetrics,
  PerformanceFramework,
  PerformanceLibraryResult,
  PerformanceScenarioKey,
  PerformanceStreamMetrics,
} from '../type';

import {
  aggregateColdRounds,
  aggregateStreamRounds,
  DOC_LONG,
  DOC_WARMUP,
  getCorpusSha256,
  PERFORMANCE_SCENARIO_METAS,
  PERFORMANCE_SCENARIOS,
  summarizeColdRun,
  summarizeStreamRun,
} from './corpus';
import {
  BENCHMARKS_ROOT,
  getGitCommitSha,
  getLockfileSha256,
  getWorkspaceSourceHash,
  resolveInstalledVersion,
} from './workspace';

export interface MountedAdapter {
  container: HTMLElement;

  update: (text: string, done: boolean) => void | Promise<void>;

  destroy: () => void | Promise<void>;
}

export interface PerformanceLibraryAdapter {
  id: string;

  name: string;

  packageName: string;

  version: string;

  source: string;

  profile: string;

  isFluxdown: boolean;

  streamingAware: boolean;

  measureBundle: () => Promise<PerformanceBundleMetrics>;

  mount: () => MountedAdapter | Promise<MountedAdapter>;
}

export interface RunFrameworkBenchmarkParams {
  framework: PerformanceFramework;

  frameworkPackage: string;

  sourcePackageDirs: string[];

  adapters: PerformanceLibraryAdapter[];

  rounds?: number;

  coldRunsPerRound?: number;

  method: string;
}

const DEFAULT_ROUNDS = 3;

const DEFAULT_COLD_RUNS = 5;

const assertRenderedOutput = (adapter: PerformanceLibraryAdapter, container: HTMLElement) => {
  const text = (container.textContent ?? '').trim();

  if (!text.includes('Section 1') || !container.querySelector('h2, h3, strong, table, ul, p')) {
    throw new Error(
      `Adapter "${adapter.id}" produced empty or unparsed Markdown DOM: ${container.innerHTML.slice(0, 200)}`,
    );
  }
};

const runStreamPass = async (
  adapter: PerformanceLibraryAdapter,
  chunks: string[],
): Promise<PerformanceStreamMetrics> => {
  const mounted = await adapter.mount();

  const frameTimes: number[] = [];

  try {
    const startTotal = performance.now();

    for (let index = 0; index < chunks.length; index += 1) {
      const chunk = chunks[index];

      if (chunk === undefined) {
        continue;
      }

      const done = index === chunks.length - 1;

      const startFrame = performance.now();

      await mounted.update(chunk, done);

      frameTimes.push(performance.now() - startFrame);
    }

    const totalMs = performance.now() - startTotal;

    return summarizeStreamRun({ totalMs, frameTimes });
  } finally {
    await mounted.destroy();
  }
};

const runColdPass = async (
  adapter: PerformanceLibraryAdapter,
  runs: number,
): Promise<PerformanceColdMetrics> => {
  const times: number[] = [];

  for (let index = 0; index < runs; index += 1) {
    const mounted = await adapter.mount();

    try {
      const start = performance.now();

      await mounted.update(DOC_LONG, true);

      times.push(performance.now() - start);
    } finally {
      await mounted.destroy();
    }
  }

  return summarizeColdRun(times);
};

export const runFrameworkPerformanceBenchmark = async ({
  framework,
  frameworkPackage,
  sourcePackageDirs,
  adapters,
  rounds = DEFAULT_ROUNDS,
  coldRunsPerRound = DEFAULT_COLD_RUNS,
  method,
}: RunFrameworkBenchmarkParams): Promise<PerformanceBenchmarkSnapshot> => {
  const bundles = new Map<string, PerformanceBundleMetrics>();

  const streamRounds = new Map<
    string,
    Record<PerformanceScenarioKey, PerformanceStreamMetrics[]>
  >();

  const coldRounds = new Map<string, PerformanceColdMetrics[]>();

  for (const adapter of adapters) {
    process.stdout.write(`  [${framework}] measuring bundle: ${adapter.name}...\n`);

    bundles.set(adapter.id, await adapter.measureBundle());

    streamRounds.set(adapter.id, {
      mediumStream: [],
      longStream: [],
      mathHtmlStream: [],
    });

    coldRounds.set(adapter.id, []);

    const warmup = await adapter.mount();

    try {
      await warmup.update(DOC_WARMUP, true);

      assertRenderedOutput(adapter, warmup.container);
    } finally {
      await warmup.destroy();
    }
  }

  for (let round = 0; round < rounds; round += 1) {
    process.stdout.write(`  [${framework}] round ${round + 1}/${rounds}...\n`);

    const order = round % 2 === 0 ? adapters : [...adapters].toReversed();

    for (const scenario of PERFORMANCE_SCENARIOS) {
      for (const adapter of order) {
        const metrics = await runStreamPass(adapter, scenario.chunks);

        const scenarioRuns = streamRounds.get(adapter.id);

        if (scenarioRuns) {
          scenarioRuns[scenario.key].push(metrics);
        }
      }
    }

    for (const adapter of order) {
      const metrics = await runColdPass(adapter, coldRunsPerRound);

      coldRounds.get(adapter.id)?.push(metrics);
    }
  }

  const libraries: PerformanceLibraryResult[] = adapters.map((adapter) => {
    const scenarioRuns = streamRounds.get(adapter.id);

    const bundle = bundles.get(adapter.id);

    const coldRuns = coldRounds.get(adapter.id);

    if (!scenarioRuns || !bundle || !coldRuns) {
      throw new Error(`Missing benchmark results for adapter "${adapter.id}"`);
    }

    return {
      id: adapter.id,
      name: adapter.name,
      packageName: adapter.packageName,
      version: adapter.version,
      source: adapter.source,
      profile: adapter.profile,
      isFluxdown: adapter.isFluxdown,
      streamingAware: adapter.streamingAware,
      metrics: {
        bundle,
        streaming: {
          mediumStream: aggregateStreamRounds(scenarioRuns.mediumStream),
          longStream: aggregateStreamRounds(scenarioRuns.longStream),
          mathHtmlStream: aggregateStreamRounds(scenarioRuns.mathHtmlStream),
        },
        coldFull: aggregateColdRounds(coldRuns),
      },
    };
  });

  const now = new Date();

  const cpuModel = cpus()[0]?.model ?? 'unknown';

  const snapshot: PerformanceBenchmarkSnapshot = {
    meta: {
      generatedAt: now.toISOString(),
      date: now.toISOString().slice(0, 10),
      framework,
      frameworkVersion: resolveInstalledVersion(frameworkPackage),
      rounds,
      coldRunsPerRound,
      corpusSha256: getCorpusSha256(),
      fluxdownCommit: getGitCommitSha(),
      fluxdownSourceHash: await getWorkspaceSourceHash(sourcePackageDirs),
      lockfileSha256: await getLockfileSha256(),
      environment: {
        node: process.version,
        jsdom: resolveInstalledVersion('jsdom'),
        platform: process.platform,
        arch: process.arch,
        cpu: cpuModel,
      },
      scenarios: PERFORMANCE_SCENARIO_METAS,
      method,
    },
    libraries,
  };

  const outputPath = resolve(BENCHMARKS_ROOT, `snapshots/${framework}.json`);

  const temporaryPath = `${outputPath}.${process.pid}.tmp`;

  try {
    await mkdir(dirname(outputPath), { recursive: true });

    await writeFile(temporaryPath, `${JSON.stringify(snapshot, null, 2)}\n`, { flag: 'wx' });

    await rename(temporaryPath, outputPath);
  } finally {
    await rm(temporaryPath, { force: true });
  }

  return snapshot;
};
