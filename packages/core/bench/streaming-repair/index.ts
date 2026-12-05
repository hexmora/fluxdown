/**
 * Unified reproducible streaming-repair differential fuzz & benchmark.
 *
 *   cd packages/core
 *   pnpm exec tsx bench/streaming-repair/index.ts --label baseline
 *
 * Groups metrics strictly without mixing denominators:
 *  - Group A: Deterministic boundaries, source conservation, exceptions, and oracles (target: 0)
 *  - Group B: Real reactive <Core> chunked vs whole MDAST/HAST & history / cached-vs-fresh (target: 0)
 *  - Group C: Sealed-block render stability (target: 0)
 *  - Group D: Streaming UX diagnostics (leak / retraction / role-flip, bucketed transparently)
 *  - Group E: Pure reactive <Core> render timing (1 warm-up + N timed trials, raw + median)
 */
import type { CompilerConfig } from '@fluxdown/types';

import { sortBy } from '@fluxdown/utils';
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { arch, cpus, platform, release, totalmem } from 'node:os';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { parseArgs } from 'node:util';

import { LexerChunker } from '../../src/states/base/text-chunker/utils/chunker';
import {
  astSignature,
  blockSignature,
  createCoreStream,
  type ProfileId,
  PROFILES,
  renderSignature,
} from './core-driver';
import { buildCorpus, type CorpusDocument } from './corpus';
import { runDeterministicOracles } from './oracles';
import { hashString, splitPrefixes, STRATEGIES, type StrategyId } from './strategies';
import { evaluateUxFrame, evaluateUxTransition, projectUnits, type Unit } from './ux-metrics';

const { values: args } = parseArgs({
  options: {
    seed: { type: 'string', default: '20261205' },
    randomDocs: { type: 'string', default: '16' },
    repeats: { type: 'string', default: '5' },
    profiles: { type: 'string', default: 'default,full' },
    strategies: { type: 'string', default: STRATEGIES.join(',') },
    label: { type: 'string', default: 'run' },
    out: { type: 'string' },
  },
});

const seed = Number(args.seed);
const randomDocs = Number(args.randomDocs);
const repeats = Number(args.repeats);
const profiles = args.profiles.split(',') as ProfileId[];
const strategies = args.strategies.split(',') as StrategyId[];

if (
  !Number.isSafeInteger(seed) ||
  !Number.isSafeInteger(randomDocs) ||
  randomDocs < 0 ||
  !Number.isSafeInteger(repeats) ||
  repeats < 0
) {
  throw new Error('Invalid numeric CLI arguments');
}

const workspace = resolve(import.meta.dirname, '../../../..');
const output = resolve(workspace, args.out ?? `.reports/streaming-repair/${args.label}.json`);

const git = (command: string): string => {
  try {
    return execSync(`git ${command}`, { cwd: workspace, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
};

const corpus = buildCorpus({ seed, randomDocs });
const corpusBytes = corpus.reduce((sum, doc) => sum + Buffer.byteLength(doc.text), 0);
const corpusSha256 = createHash('sha256').update(JSON.stringify(corpus)).digest('hex');

const manifest = corpus.map((doc) => ({
  id: doc.id,
  category: doc.category,
  bytes: Buffer.byteLength(doc.text),
  sha256: createHash('sha256').update(doc.text).digest('hex').slice(0, 12),
}));

const schedules = new Map<string, string[]>();

const prefixesOf = (doc: CorpusDocument, strategy: StrategyId): string[] => {
  const key = `${doc.id}\u0000${strategy}`;
  let list = schedules.get(key);

  if (!list) {
    list = splitPrefixes(doc.text, strategy, hashString(`${seed}:${doc.id}:${strategy}`));
    schedules.set(key, list);
  }

  return list;
};

interface StrategyMetrics {
  prefixes: number;
  // Group A (stream-level)
  sourceConservationFailures: number;
  chunkIncrementalFailures: number;
  exceptions: number;
  // Group B (real reactive Core)
  coreAstWholeMismatches: number;
  coreHastWholeMismatches: number;
  coreAstHistoryMismatches: number;
  coreHastHistoryMismatches: number;
  cachedVsFreshMismatches: number;
  // Group C (sealed blocks)
  sealedChecks: number;
  sealedFailures: number;
  // Group D (UX diagnostics; not applicable to split UTF-16 surrogates)
  uxFrames: number;
  uxAnomalyFrames: number;
  uxLeakFrames: number;
  uxRoleFrames: number;
  uxBadCharFrames: number;
  uxTransitions: number;
  uxUnstableTransitions: number;
  uxRetractions: number;
  uxRoleFlips: number;
  uxBuckets: Record<string, number>;
  // Group E (pure timing)
  timing: {
    trialsMs: number[];
    medianMs: number;
    minMs: number;
    maxMs: number;
    prefixesPerSecond: number;
    usPerPrefix: number;
    inputKiBPerSecond: number;
  };
}

const emptyStrategyMetrics = (): StrategyMetrics => ({
  prefixes: 0,
  sourceConservationFailures: 0,
  chunkIncrementalFailures: 0,
  exceptions: 0,
  coreAstWholeMismatches: 0,
  coreHastWholeMismatches: 0,
  coreAstHistoryMismatches: 0,
  coreHastHistoryMismatches: 0,
  cachedVsFreshMismatches: 0,
  sealedChecks: 0,
  sealedFailures: 0,
  uxFrames: 0,
  uxAnomalyFrames: 0,
  uxLeakFrames: 0,
  uxRoleFrames: 0,
  uxBadCharFrames: 0,
  uxTransitions: 0,
  uxUnstableTransitions: 0,
  uxRetractions: 0,
  uxRoleFlips: 0,
  uxBuckets: {},
  timing: {
    trialsMs: [],
    medianMs: Number.NaN,
    minMs: Number.NaN,
    maxMs: Number.NaN,
    prefixesPerSecond: Number.NaN,
    usPerPrefix: Number.NaN,
    inputKiBPerSecond: Number.NaN,
  },
});

const median = (values: number[]): number => {
  const sorted = sortBy(values, (value) => value);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};

const pct = (part: number, whole: number): string =>
  whole ? `${((part / whole) * 100).toFixed(3)}%` : '0%';

const timeProfileStrategy = (build: CompilerConfig, strategy: StrategyId): number => {
  const start = performance.now();

  for (const doc of corpus) {
    const live = createCoreStream({ build, chunk: true, captureAst: false, safe: false });

    try {
      for (const prefix of prefixesOf(doc, strategy)) {
        live.next(prefix);
      }
    } finally {
      live.destroy();
    }
  }

  return performance.now() - start;
};

const hashFiles = (relativePaths: string[]): string => {
  const hash = createHash('sha256');

  for (const path of relativePaths) {
    hash.update(path);
    hash.update('\0');
    hash.update(readFileSync(resolve(workspace, path)));
  }

  return hash.digest('hex');
};

const HARNESS_FILES = [
  'packages/core/bench/streaming-repair/corpus.ts',
  'packages/core/bench/streaming-repair/strategies.ts',
  'packages/core/bench/streaming-repair/core-driver.ts',
  'packages/core/bench/streaming-repair/oracles.ts',
  'packages/core/bench/streaming-repair/ux-metrics.ts',
  'packages/core/bench/streaming-repair/index.ts',
];

const SOURCE_SCOPE =
  'packages/core-plugins/src packages/core/src packages/mdast/src packages/utils/src';

const environment = {
  node: process.version,
  pnpm: (() => {
    try {
      return execSync('pnpm -v', { encoding: 'utf8' }).trim();
    } catch {
      return 'unknown';
    }
  })(),
  platform: `${platform()} ${release()} ${arch()}`,
  cpu: cpus()[0]?.model ?? 'unknown',
  logicalCpus: cpus().length,
  memoryGiB: Math.round(totalmem() / 2 ** 30),
  commit: git('rev-parse HEAD'),
  sourceDiffFiles: git(`diff HEAD --name-only -- ${SOURCE_SCOPE}`).split('\n').filter(Boolean),
  sourceDiffSha256: createHash('sha256')
    .update(git(`diff HEAD -- ${SOURCE_SCOPE}`))
    .digest('hex'),
  harnessSha256: hashFiles(HARNESS_FILES),
};

process.stdout.write(
  `streaming-repair label=${args.label} seed=${seed} docs=${corpus.length} bytes=${corpusBytes} ` +
    `repeats=${repeats} node=${environment.node} commit=${environment.commit.slice(0, 10)}\n`,
);

// Run Group A deterministic boundary oracles once.
const oracles = runDeterministicOracles();
const oracleTotalChecks = Object.values(oracles.counters).reduce(
  (sum, item) => sum + item.checks,
  0,
);
const oracleTotalFailures = Object.values(oracles.counters).reduce(
  (sum, item) => sum + item.failures,
  0,
);

process.stdout.write(
  `\n## Group A: Deterministic Boundary Oracles (${oracleTotalFailures}/${oracleTotalChecks} failed)\n` +
    '| oracle | checks | failures |\n|---|---:|---:|\n',
);

for (const [name, counter] of Object.entries(oracles.counters)) {
  process.stdout.write(`| ${name} | ${counter.checks} | ${counter.failures} |\n`);
}

const profileResults: Record<string, unknown> = {};

for (const profile of profiles) {
  const build = PROFILES[profile];

  if (!build) {
    throw new Error(`Unknown profile: ${profile}`);
  }

  // Settled final units per document (repairEnding: false, chunk: false for ground truth).
  const settledFinals = new Map<string, Unit[]>();

  for (const doc of corpus) {
    const settled = createCoreStream({
      build: { ...build, repairEnding: false },
      chunk: false,
      captureAst: false,
      safe: false,
    });

    try {
      settledFinals.set(doc.id, projectUnits(settled.next(doc.text)));
    } finally {
      settled.destroy();
    }
  }

  const perStrategy = Object.fromEntries(
    strategies.map((strategy) => [strategy, emptyStrategyMetrics()]),
  ) as Record<StrategyId, StrategyMetrics>;

  const sampleFailures: Array<Record<string, unknown>> = [];

  for (const doc of corpus) {
    const reference = new Map<string, [string, string]>();
    const finalUnits = settledFinals.get(doc.id)!;

    for (const strategy of strategies) {
      const metrics = perStrategy[strategy]!;
      const live = createCoreStream({ build, chunk: true, captureAst: true, safe: false });
      const whole = createCoreStream({ build, chunk: false, captureAst: true, safe: false });
      const chunker = new LexerChunker();
      let previousCuts: string[] = [];
      let previousBlocks: string[] = [];
      let previousUnits: Unit[] | null = null;

      try {
        for (const prefix of prefixesOf(doc, strategy)) {
          metrics.prefixes += 1;

          try {
            const cuts = chunker.chunk(prefix, build);
            const freshCuts = new LexerChunker().chunk(prefix, build);

            if (cuts.join('') !== prefix) {
              metrics.sourceConservationFailures += 1;
            }

            if (JSON.stringify(cuts) !== JSON.stringify(freshCuts)) {
              metrics.chunkIncrementalFailures += 1;

              if (sampleFailures.length < 40) {
                sampleFailures.push({
                  kind: 'chunkIncremental',
                  profile,
                  doc: doc.id,
                  strategy,
                  prefix: prefix.slice(-80),
                  cuts,
                  freshCuts,
                });
              }
            }

            const rendered = live.next(prefix);
            const wholeRendered = whole.next(prefix);
            const astSig = astSignature(live.astFor(cuts));
            const wholeAstSig = astSignature(whole.astFor([prefix]));
            const hastSig = renderSignature(rendered);
            const wholeHastSig = renderSignature(wholeRendered);

            if (astSig !== wholeAstSig) {
              metrics.coreAstWholeMismatches += 1;

              if (sampleFailures.length < 40) {
                sampleFailures.push({
                  kind: 'coreAstWhole',
                  profile,
                  doc: doc.id,
                  strategy,
                  prefix: prefix.slice(-80),
                  cuts,
                });
              }
            }

            if (hastSig !== wholeHastSig) {
              metrics.coreHastWholeMismatches += 1;

              if (sampleFailures.length < 40) {
                sampleFailures.push({
                  kind: 'coreHastWhole',
                  profile,
                  doc: doc.id,
                  strategy,
                  prefix: prefix.slice(-80),
                  cuts,
                });
              }
            }

            if (strategy === 'cp1') {
              reference.set(prefix, [astSig, hastSig]);
            } else if (strategy !== 'utf16-split') {
              const expected = reference.get(prefix);

              if (expected) {
                if (expected[0] !== astSig) metrics.coreAstHistoryMismatches += 1;
                if (expected[1] !== hastSig) metrics.coreHastHistoryMismatches += 1;
              }
            }

            // Cached vs fresh Core verification on sampled prefixes (every 10th + last).
            if (
              (strategy === 'cp1' || strategy === 'utf8-random') &&
              (metrics.prefixes % 10 === 0 || prefix === doc.text)
            ) {
              const fresh = createCoreStream({
                build,
                chunk: true,
                captureAst: false,
                safe: false,
              });

              try {
                if (renderSignature(fresh.next(prefix)) !== hastSig) {
                  metrics.cachedVsFreshMismatches += 1;
                }
              } finally {
                fresh.destroy();
              }
            }

            // Group C: Sealed-block stability.
            const blockSigs = rendered.map(blockSignature);
            const sealedLimit = Math.min(previousCuts.length - 1, cuts.length - 1);

            for (let index = 0; index < sealedLimit; index += 1) {
              if (previousCuts[index] !== cuts[index]) {
                break;
              }

              metrics.sealedChecks += 1;

              if (previousBlocks[index] !== blockSigs[index]) {
                metrics.sealedFailures += 1;
              }
            }

            previousCuts = cuts;
            previousBlocks = blockSigs;

            // Group D: UX diagnostics (skip UTF-16 split surrogate frames where lone surrogates are expected).
            if (strategy !== 'utf16-split') {
              const units = projectUnits(rendered);
              const ux = evaluateUxFrame(prefix, units, finalUnits);

              metrics.uxFrames += 1;

              if (ux.leak) metrics.uxLeakFrames += 1;
              if (ux.roleMismatch) metrics.uxRoleFrames += 1;
              if (ux.badChar) metrics.uxBadCharFrames += 1;

              if (ux.leak || ux.roleMismatch || ux.badChar) {
                metrics.uxAnomalyFrames += 1;

                if (ux.bucket) {
                  metrics.uxBuckets[ux.bucket] = (metrics.uxBuckets[ux.bucket] ?? 0) + 1;
                }
              }

              if (previousUnits) {
                const transition = evaluateUxTransition(previousUnits, units);

                metrics.uxTransitions += 1;

                if (transition.retracted) metrics.uxRetractions += 1;
                if (transition.roleFlip) metrics.uxRoleFlips += 1;
                if (transition.retracted || transition.roleFlip) {
                  metrics.uxUnstableTransitions += 1;
                }
              }

              previousUnits = units;
            }
          } catch (error) {
            metrics.exceptions += 1;

            if (sampleFailures.length < 40) {
              sampleFailures.push({
                kind: 'exception',
                profile,
                doc: doc.id,
                strategy,
                prefix: prefix.slice(-80),
                error: String(error),
              });
            }

            previousUnits = null;
          }
        }
      } finally {
        live.destroy();
        whole.destroy();
      }
    }
  }

  // Group E: Pure render timing (1 untimed warm-up + `repeats` timed runs per strategy).
  if (repeats > 0) {
    for (const strategy of strategies) {
      timeProfileStrategy(build, strategy);
    }

    const trialsByStrategy = Object.fromEntries(
      strategies.map((strategy) => [strategy, [] as number[]]),
    ) as Record<StrategyId, number[]>;

    for (let trial = 0; trial < repeats; trial += 1) {
      for (const strategy of strategies) {
        trialsByStrategy[strategy]!.push(timeProfileStrategy(build, strategy));
      }
    }

    for (const strategy of strategies) {
      const trials = trialsByStrategy[strategy]!;
      const ms = median(trials);
      const metrics = perStrategy[strategy]!;

      metrics.timing = {
        trialsMs: trials.map((value) => Number(value.toFixed(2))),
        medianMs: Number(ms.toFixed(2)),
        minMs: Number(Math.min(...trials).toFixed(2)),
        maxMs: Number(Math.max(...trials).toFixed(2)),
        prefixesPerSecond: Number(((metrics.prefixes * 1000) / ms).toFixed(1)),
        usPerPrefix: Number(((ms * 1000) / metrics.prefixes).toFixed(2)),
        inputKiBPerSecond: Number(((corpusBytes * 1000) / (1024 * ms)).toFixed(2)),
      };
    }
  }

  profileResults[profile] = { config: build, perStrategy, sampleFailures };

  process.stdout.write(
    `\n## Profile=${profile} (Groups A/B/C Strict Correctness & Group E Timing)\n` +
      '| strategy | prefixes | A:src/inc/exc | B:astW/hastW/hist/fresh | C:sealed | E:median ms | us/prefix | pref/s |\n' +
      '|---|---:|---|---|---|---|---:|---:|---:|\n',
  );

  for (const strategy of strategies) {
    const m = perStrategy[strategy]!;

    process.stdout.write(
      `| ${strategy} | ${m.prefixes} | ${m.sourceConservationFailures}/${m.chunkIncrementalFailures}/${m.exceptions} | ` +
        `${m.coreAstWholeMismatches}/${m.coreHastWholeMismatches}/${m.coreAstHistoryMismatches + m.coreHastHistoryMismatches}/${m.cachedVsFreshMismatches} | ` +
        `${m.sealedFailures}/${m.sealedChecks} | ${m.timing.medianMs} | ${m.timing.usPerPrefix} | ${m.timing.prefixesPerSecond} |\n`,
    );
  }

  const uxTotals = strategies.reduce(
    (acc, strategy) => {
      const m = perStrategy[strategy]!;

      acc.frames += m.uxFrames;
      acc.anom += m.uxAnomalyFrames;
      acc.leak += m.uxLeakFrames;
      acc.role += m.uxRoleFrames;
      acc.trans += m.uxTransitions;
      acc.unst += m.uxUnstableTransitions;
      acc.ret += m.uxRetractions;
      acc.flip += m.uxRoleFlips;

      for (const [bucket, count] of Object.entries(m.uxBuckets)) {
        acc.buckets[bucket] = (acc.buckets[bucket] ?? 0) + count;
      }

      return acc;
    },
    {
      frames: 0,
      anom: 0,
      leak: 0,
      role: 0,
      trans: 0,
      unst: 0,
      ret: 0,
      flip: 0,
      buckets: {} as Record<string, number>,
    },
  );

  process.stdout.write(
    `Group D (UX Diagnostics, ${uxTotals.frames} frames): anomaly=${uxTotals.anom} (${pct(uxTotals.anom, uxTotals.frames)}), ` +
      `leak=${uxTotals.leak} (${pct(uxTotals.leak, uxTotals.frames)}), role=${uxTotals.role} (${pct(uxTotals.role, uxTotals.frames)}), ` +
      `unstable=${uxTotals.unst}/${uxTotals.trans} (${pct(uxTotals.unst, uxTotals.trans)}), ` +
      `buckets=${JSON.stringify(uxTotals.buckets)}\n`,
  );
}

const report = {
  schema: 1,
  label: args.label,
  generatedAt: new Date().toISOString(),
  params: {
    seed,
    randomDocs,
    repeats,
    profiles,
    strategies,
    corpusDocs: corpus.length,
    corpusBytes,
    corpusSha256,
  },
  environment,
  manifest,
  oracles: {
    totalChecks: oracleTotalChecks,
    totalFailures: oracleTotalFailures,
    counters: oracles.counters,
    failures: oracles.failures,
  },
  profiles: profileResults,
};

mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`\nWrote ${output}\n`);
