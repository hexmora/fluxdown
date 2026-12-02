export type PerformanceFramework = 'react' | 'vue' | 'solid' | 'svelte' | 'angular';

export type PerformanceScenarioKey = 'mediumStream' | 'longStream' | 'mathHtmlStream';

export interface RepairBenchmarkCategory {
  category: string;

  cases: number;

  jumpFrameRate: number;
}

export interface RepairBenchmarkLibrary {
  id: string;

  name: string;

  version: string;

  source: string;

  profile: string;

  metrics: {
    cases: number;

    jumpFrameRate: number;
  };

  categories: RepairBenchmarkCategory[];
}

export interface RepairBenchmarkMeta {
  generatedAt: string;

  date: string;

  cases: number;

  framesPerLibrary: number;

  categories: string[];

  corpusSha256: string;

  fluxdownCommit: string;

  fluxdownSourceHash: string;

  lockfileSha256: string;

  source: string;

  environment: {
    node: string;

    react: string;

    jsdom: string;
  };

  method: string;
}

export interface RepairBenchmarkSnapshot {
  meta: RepairBenchmarkMeta;

  libraries: RepairBenchmarkLibrary[];
}

export interface PerformanceBundleMetrics {
  rawBytes: number;

  gzipBytes: number;

  brotliBytes: number;

  lazyBytes: number;

  lazyChunks: number;
}

export interface PerformanceStreamMetrics {
  chunks: number;

  totalMs: number;

  meanMs: number;

  p50Ms: number;

  p95Ms: number;

  p99Ms: number;
}

export interface PerformanceColdMetrics {
  medianMs: number;

  meanMs: number;
}

export interface PerformanceLibraryMetrics {
  bundle: PerformanceBundleMetrics;

  streaming: Record<PerformanceScenarioKey, PerformanceStreamMetrics>;

  coldFull: PerformanceColdMetrics;
}

export interface PerformanceLibraryResult {
  id: string;

  name: string;

  packageName: string;

  version: string;

  source: string;

  profile: string;

  isFluxdown: boolean;

  streamingAware: boolean;

  metrics: PerformanceLibraryMetrics;
}

export interface PerformanceScenarioMeta {
  key: PerformanceScenarioKey;

  chars: number;

  chunks: number;

  chunkSize: number;
}

export interface PerformanceBenchmarkMeta {
  generatedAt: string;

  date: string;

  framework: PerformanceFramework;

  frameworkVersion: string;

  rounds: number;

  coldRunsPerRound: number;

  corpusSha256: string;

  fluxdownCommit: string;

  fluxdownSourceHash: string;

  lockfileSha256: string;

  environment: {
    node: string;

    jsdom: string;

    platform: string;

    arch: string;

    cpu: string;
  };

  scenarios: PerformanceScenarioMeta[];

  method: string;
}

export interface PerformanceBenchmarkSnapshot {
  meta: PerformanceBenchmarkMeta;

  libraries: PerformanceLibraryResult[];
}
