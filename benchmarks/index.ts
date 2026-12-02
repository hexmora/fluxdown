import type {
  PerformanceBenchmarkSnapshot,
  PerformanceFramework,
  RepairBenchmarkSnapshot,
} from './type';

import angularPerformanceData from './snapshots/angular.json';
import reactPerformanceData from './snapshots/react.json';
import repairData from './snapshots/repair.json';
import solidPerformanceData from './snapshots/solid.json';
import sveltePerformanceData from './snapshots/svelte.json';
import vuePerformanceData from './snapshots/vue.json';

export * from './type';

export const repairBenchmark: RepairBenchmarkSnapshot = repairData;

export const reactPerformanceBenchmark = reactPerformanceData as PerformanceBenchmarkSnapshot;

export const vuePerformanceBenchmark = vuePerformanceData as PerformanceBenchmarkSnapshot;

export const solidPerformanceBenchmark = solidPerformanceData as PerformanceBenchmarkSnapshot;

export const sveltePerformanceBenchmark = sveltePerformanceData as PerformanceBenchmarkSnapshot;

export const angularPerformanceBenchmark = angularPerformanceData as PerformanceBenchmarkSnapshot;

export const performanceBenchmarks: Record<PerformanceFramework, PerformanceBenchmarkSnapshot> = {
  react: reactPerformanceBenchmark,
  vue: vuePerformanceBenchmark,
  solid: solidPerformanceBenchmark,
  svelte: sveltePerformanceBenchmark,
  angular: angularPerformanceBenchmark,
};
