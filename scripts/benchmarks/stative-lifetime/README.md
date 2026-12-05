# Stative streaming lifetime benchmark

The paired run compares Fluxdown baseline `5e4c6f6f6efaa42208f33786f92f0287d05efe3c`
and the integrated implementation `86a1d7d35baaeb4af66375a391990eb11d3c87b5`.
The benchmark and package verification use Apple M5 Pro (Mac17,9, arm64,
15 logical CPUs), 48 GiB RAM, macOS 26.5.1 (25F80), Node 24.22.1,
V8 13.6.233.17-node.58, pnpm 11.6.0 and tsx 4.23.13. Both implementations run
from workspace source with the same frozen lockfile and JSX configuration.
The common script SHA-256 is
`5eff49647d6a638e7d7eb5e5bc3ccbb39a9772431aaa844b5411b2a5a41b8450`.

| Scenario                    | Workload and probe                                                                                                                                  |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core`                      | Mount, append, replace a Markdown document and destroy. Probe the Core closure, text state and configuration.                                       |
| `core-held`                 | Same workload with caller-retained closed handles. Probe the configuration and the caller-held handle as a control.                                 |
| `list`, `keyed`             | Insert and retire an item in a long-lived positional or keyed list. Probe its payload and native subscription handles, including forwarding views.  |
| `switch`                    | Replace a selected branch and update its payload before selecting idle. Probe the retired state, graph node and payload.                            |
| `switch-reentrant`          | Unmount synchronously from the replacement mapper. Probe the last payload and root, and count residual observers on the shared replacement.         |
| `teardown-error`            | Retain an owner after its first cleanup throws. Probe the payload captured by a later, uncalled cleanup.                                            |
| `live-once`                 | Keep rendered one-shot handles alive. Probe the initialization payload after each handle publishes a scalar result.                                 |
| `core-long-lived-churn`     | Grow, patch, append to and clear one live Core document. Probe each retired patch.                                                                  |
| `list-error`, `keyed-error` | Throw during a retained position update or keyed replacement attachment. Keep the terminated parent and probe its retired entry payload.            |
| `core-block-snapshot`       | Fork and destroy initialized blocks, then first-read lengths and prefix length. Probe retired forks and count observers on the borrowed raw source. |

## Reproduce

Run from a repository that has the implementation commit, with Node 24.22.1 and
Corepack pnpm 11.6.0 available. Both runs use the same command for each scenario
and mode. The raw run executes baseline first.

```sh
set -e
repo=$(git rev-parse --show-toplevel)
scratch=$(mktemp -d /tmp/fluxdown-lifetime.XXXXXXXX)
base=5e4c6f6f6efaa42208f33786f92f0287d05efe3c
fix=86a1d7d35baaeb4af66375a391990eb11d3c87b5
bench=scripts/benchmarks/stative-lifetime/lifetime.mts

git clone --shared --no-checkout "$repo" "$scratch/baseline"
git -C "$scratch/baseline" switch --detach "$base"
mkdir -p "$scratch/baseline/$(dirname "$bench")"
git -C "$repo" show "$fix:$bench" > "$scratch/baseline/$bench"
git clone --shared --no-checkout "$repo" "$scratch/optimized"
git -C "$scratch/optimized" switch --detach "$fix"
shasum -a 256 "$scratch/baseline/$bench" "$scratch/optimized/$bench"

for variant in baseline optimized; do
  (
    cd "$scratch/$variant"
    HUSKY=0 corepack pnpm install --frozen-lockfile
    for run in 1 2 3; do
      for scenario in core core-held list keyed switch switch-reentrant teardown-error \
        live-once core-long-lived-churn list-error keyed-error core-block-snapshot; do
        for mode in heap gc; do
          TSX_TSCONFIG_PATH=packages/core/tsconfig.json node --expose-gc --import tsx \
            "$bench" "$scenario" "$variant-r$run" "$mode" 2000 >> "$scratch/$variant.jsonl"
        done
      done
    done
  )
done
```

## Measurement

- Each revision runs 12 scenarios × 3 repeats × 2 modes in fresh processes
  for 144,000 measured rounds per revision. Each process warms up for 200 rounds
  and samples every 250 rounds.
- Heap mode registers zero target WeakRefs and stores phase timings in
  fixed-size typed arrays. It records instantaneous `heapUsed`, calls GC five
  times across separate event-loop turns, and records the median of the last
  three heap readings. Ordinary least squares over all seven checkpoints from
  500 to 2,000 produces each process's steady slope.
- A separate GC process per repeat probes reachability with WeakRef. It waits
  20 ms after the GC sequence, then records cleared refs and asynchronous
  FinalizationRegistry callbacks separately. The WeakRef count is an observation
  at that deadline. The finalizer count is auxiliary.
- Mount, update and unmount sections use `performance.now()`. Throughput divides
  rounds by the sum of the measured phase durations. Probe registration, GC
  sweeps and checkpoint waits run outside the timed heap-mode operations. Where
  the workload keeps handles or has no work in a phase, the scenario table and
  phase names describe the operation rather than implying a browser lifecycle.
- The reported heap is V8 heap in Node. Intentionally retained handles, final
  scalar snapshots and runtime caches are included. Browser renderers and RSS
  are outside the measurement.

Raw records are available for [baseline](results/baseline.jsonl) and
[optimized](results/optimized.jsonl). The report uses the medians of the three
processes, and the JSONL records retain every process, checkpoint, GC reading,
phase percentile and probe count.

## Paired results

Arrows read baseline → integrated. Phase times are in µs. WeakRef results
are cleared/sample counts at 2,000 rounds, with a range where repeats
differ. Each row pairs separate GC and heap-mode processes for the same workload.
The throughput change uses the two process medians.

| Scenario                | WeakRef probe at 2,000          |   GC slope (B/round) |                     Rounds/s |                 Mount p50/p95 |                Update p50/p95 |             Unmount p50/p95 |
| ----------------------- | ------------------------------- | -------------------: | ---------------------------: | ----------------------------: | ----------------------------: | --------------------------: |
| `core`                  | 2,000/2,000 → 2,000/2,000       |  -107.36 → -1,055.27 |        911.5 → 901.5 (-1.1%) | 562.83/805.21 → 597.40/859.21 | 365.46/524.83 → 369.67/546.37 |   65.00/91.50 → 69.83/98.96 |
| `core-held`             | 0/2,000 → 2,000/2,000           |   20,697.96 → -99.91 |        919.0 → 905.4 (-1.5%) | 559.06/758.17 → 598.23/840.92 | 364.25/537.04 → 369.06/532.83 |   61.96/88.17 → 69.83/96.67 |
| `list`                  | 0/2,000 → 2,000/2,000           |       141.66 → 44.53 |  20,479.4 → 20,125.8 (-1.7%) |     46.00/52.08 → 46.50/53.54 |         0.08/0.13 → 0.08/0.17 |       1.50/2.50 → 1.75/2.67 |
| `keyed`                 | 2,000/4,000 → 4,000/4,000       |       145.78 → 48.86 |  19,722.7 → 19,475.8 (-1.3%) |     47.29/54.54 → 47.67/54.79 |         0.08/0.13 → 0.08/0.13 |       1.83/3.21 → 2.17/3.50 |
| `switch`                | 2,000/2,000 → 1,999–2,000/2,000 |      104.67 → 101.76 |  11,046.0 → 10,906.7 (-1.3%) |     44.38/48.75 → 44.92/49.83 |     39.88/42.42 → 40.12/43.12 |       4.96/6.58 → 5.33/6.67 |
| `switch-reentrant`      | 0/2,000 → 2,000/2,000           |    25,497.97 → 38.82 | 11,350.7 → 10,170.6 (-10.4%) |     43.46/48.88 → 50.58/57.13 |     38.92/41.71 → 41.79/45.04 |       4.37/6.50 → 4.17/5.50 |
| `teardown-error`        | 0/2,000 → 2,000/2,000           |    16,871.28 → 95.62 |  23,719.4 → 23,162.0 (-2.3%) |     40.87/44.87 → 41.83/44.50 |         0.04/0.04 → 0.04/0.08 |       0.88/1.04 → 1.00/1.13 |
| `live-once`             | 0/2,000 → 2,000/2,000           | 17,637.73 → 1,460.45 |  22,742.4 → 22,931.3 (+0.8%) |     42.62/46.88 → 42.75/46.63 |         0.42/0.88 → 0.46/0.88 |       0.04/0.08 → 0.04/0.08 |
| `core-long-lived-churn` | 2,000/2,000 → 2,000/2,000       |      557.73 → 174.70 |    1,859.2 → 1,805.5 (-2.9%) | 287.92/392.04 → 298.87/435.67 | 121.75/173.83 → 125.10/177.67 | 85.71/118.88 → 88.96/122.58 |
| `list-error`            | 0/2,000 → 2,000/2,000           | 29,110.95 → 7,910.67 | 16,414.5 → 14,632.6 (-10.9%) |     55.15/64.12 → 59.83/69.25 |         3.88/5.67 → 6.42/8.79 |       0.08/0.13 → 0.08/0.13 |
| `keyed-error`           | 0/2,000 → 2,000/2,000           | 25,260.62 → 3,364.57 |  14,146.6 → 13,040.3 (-7.8%) |     52.58/60.92 → 54.58/62.87 |     16.08/20.92 → 19.50/25.42 |       0.04/0.13 → 0.04/0.13 |
| `core-block-snapshot`   | 0/2,000 → 2,000/2,000           |    14,350.24 → 47.43 |  67,905.9 → 73,455.1 (+8.2%) |        4.79/7.21 → 8.29/11.17 |        7.88/12.13 → 2.17/2.71 |       0.83/1.25 → 2.08/2.67 |

### Checkpoints

Each heap value is the process median of post-GC heap in decimal MB. The matching
probe is named in the workload source. Only the primary probe is shown here.

| Scenario                |     Heap at 500 |   Heap at 1,000 |   Heap at 2,000 |            Probe at 500 |            Probe at 1,000 |
| ----------------------- | --------------: | --------------: | --------------: | ----------------------: | ------------------------: |
| `core`                  | 23.894 → 23.941 | 24.246 → 23.087 | 23.776 → 22.519 |       500/500 → 500/500 | 1,000/1,000 → 1,000/1,000 |
| `core-held`             | 34.399 → 24.455 | 44.857 → 24.153 | 65.459 → 24.511 |         0/500 → 500/500 |     0/1,000 → 1,000/1,000 |
| `list`                  | 20.957 → 21.091 | 21.038 → 21.119 | 21.181 → 21.166 |         0/500 → 500/500 |     0/1,000 → 1,000/1,000 |
| `keyed`                 | 21.093 → 21.219 | 21.186 → 21.263 | 21.329 → 21.307 | 500/1,000 → 1,000/1,000 | 1,000/2,000 → 2,000/2,000 |
| `switch`                | 21.057 → 21.261 | 21.088 → 21.295 | 21.222 → 21.416 |       500/500 → 500/500 | 1,000/1,000 → 1,000/1,000 |
| `switch-reentrant`      | 38.848 → 20.843 | 51.586 → 20.856 | 77.103 → 20.907 |         0/500 → 500/500 |     0/1,000 → 1,000/1,000 |
| `teardown-error`        | 28.680 → 20.458 | 37.119 → 20.510 | 53.998 → 20.613 |         0/500 → 500/500 |     0/1,000 → 1,000/1,000 |
| `live-once`             | 29.245 → 21.330 | 38.102 → 22.097 | 55.725 → 23.544 |         0/500 → 500/500 |     0/1,000 → 1,000/1,000 |
| `core-long-lived-churn` | 25.412 → 25.393 | 25.686 → 25.462 | 26.261 → 25.679 |       500/500 → 500/500 | 1,000/1,000 → 1,000/1,000 |
| `list-error`            | 35.353 → 24.885 | 49.951 → 28.870 | 79.054 → 36.780 |         0/500 → 500/500 |     0/1,000 → 1,000/1,000 |
| `keyed-error`           | 33.424 → 22.649 | 46.086 → 24.371 | 71.338 → 27.717 |         0/500 → 500/500 |     0/1,000 → 1,000/1,000 |
| `core-block-snapshot`   | 31.060 → 21.012 | 38.229 → 21.035 | 52.578 → 21.088 |         0/500 → 500/500 |     0/1,000 → 1,000/1,000 |

### Per-process spread

Ranges list the minimum and maximum of the three process measurements.
The JSONL also includes every instantaneous heap reading and phase percentile.

| Scenario                |         2,000-round heap range (MB) |                         Slope range (B/round) |                 Throughput range (rounds/s) |
| ----------------------- | ----------------------------------: | --------------------------------------------: | ------------------------------------------: |
| `core`                  | 22.257 to 24.264 → 22.518 to 22.743 |  -1,084.53 to -11.04 → -1,142.54 to -1,053.99 |             893.5 to 912.3 → 735.1 to 913.0 |
| `core-held`             | 65.451 to 65.460 → 24.501 to 26.013 |    20,696.53 to 20,755.09 → -130.01 to 911.24 |             905.8 to 926.6 → 889.4 to 910.5 |
| `list`                  | 21.177 to 21.183 → 21.159 to 21.176 |             141.56 to 142.90 → 44.53 to 44.59 | 20,451.3 to 20,564.6 → 20,045.1 to 20,306.0 |
| `keyed`                 | 21.327 to 21.329 → 21.307 to 21.307 |             145.78 to 145.79 → 48.81 to 48.86 | 19,640.3 to 19,994.1 → 19,441.8 to 19,554.1 |
| `switch`                | 21.213 to 21.222 → 21.407 to 21.423 |             98.92 to 104.79 → 94.44 to 102.01 | 10,986.8 to 11,170.0 → 10,761.0 to 10,920.1 |
| `switch-reentrant`      | 77.102 to 77.105 → 20.906 to 20.915 |       25,497.97 to 25,498.23 → 38.81 to 38.82 | 11,279.2 to 11,400.9 → 10,146.3 to 10,256.2 |
| `teardown-error`        | 53.997 to 54.000 → 20.613 to 20.620 |       16,871.28 to 16,871.35 → 95.61 to 95.62 | 23,288.6 to 24,286.2 → 22,929.3 to 23,330.8 |
| `live-once`             | 55.725 to 55.726 → 23.543 to 23.561 | 17,637.67 to 17,637.73 → 1,460.45 to 1,460.45 | 22,468.7 to 22,880.3 → 22,354.5 to 23,017.2 |
| `core-long-lived-churn` | 26.246 to 26.267 → 24.136 to 25.691 |        533.11 to 558.64 → -1,136.47 to 178.18 |     1,847.7 to 1,860.8 → 1,775.5 to 1,839.3 |
| `list-error`            | 79.054 to 79.055 → 36.778 to 36.788 | 29,110.92 to 29,111.32 → 7,910.62 to 7,911.21 | 16,383.2 to 16,510.6 → 14,588.8 to 14,639.8 |
| `keyed-error`           | 71.335 to 71.338 → 27.717 to 27.726 | 25,260.44 to 25,260.73 → 3,364.57 to 3,364.59 | 14,135.7 to 14,204.3 → 12,973.8 to 13,126.3 |
| `core-block-snapshot`   | 52.568 to 52.579 → 21.087 to 21.088 |       14,350.06 to 14,350.29 → 47.38 to 47.43 | 66,372.1 to 68,332.1 → 71,026.3 to 74,062.9 |

### Observer counts

Counts use each scenario’s explicit observer probe. Reentrant switch and block
counts are readings on a shared borrowed source. List error counts sum the
remaining borrowed observers after each measured failure.

| Scenario              | 500 rounds | 1,000 rounds | 2,000 rounds |
| --------------------- | ---------: | -----------: | -----------: |
| `switch-reentrant`    |    700 → 0 |    1,200 → 0 |    2,200 → 0 |
| `list-error`          |    500 → 0 |    1,000 → 0 |    2,000 → 0 |
| `keyed-error`         |    500 → 0 |    1,000 → 0 |    2,000 → 0 |
| `core-block-snapshot` |      1 → 0 |        1 → 0 |        1 → 0 |

The reentrant switch's baseline count includes the 200 warmup observers.
The block scenario measures the single connection on the borrowed raw source
and separately probes every fork sharing that connection.
For the first Core-held repeat at 2,000 rounds, instantaneous heap was
159,078,528 → 58,312,952 bytes and post-GC heap was
65,450,640 → 24,500,888 bytes. The already healthy ordinary-switch probe left
one object per kind at the final GC deadline in one integrated process.

The largest median throughput decreases were position-list failure (10.9%),
reentrant switch (10.4%) and keyed-list failure (7.8%). The late block lookup
improved despite higher fork and destroy costs. All three phase percentiles for
every scenario appear above. The smaller Core differences should be read
alongside the process spreads. Positive slopes remain in scenarios that
intentionally keep live or closed owners and their legitimate state.

## Verification

```sh
for pkg in stative @fluxdown/core @fluxdown/core-plugins; do
  NODE_OPTIONS=--expose-gc corepack pnpm --filter "$pkg" test
  corepack pnpm --filter "$pkg" typecheck
  corepack pnpm --filter "$pkg" build
  corepack pnpm --filter "$pkg" lint
done
corepack pnpm exec tsc --ignoreConfig --noEmit --target ES2023 --module ESNext \
  --moduleResolution bundler --jsx react-jsx --jsxImportSource stative \
  --types node --strict --skipLibCheck scripts/benchmarks/stative-lifetime/lifetime.mts
```

| Package                | Jest suites / tests passed | Typecheck | Build  | Lint               |
| ---------------------- | -------------------------: | --------- | ------ | ------------------ |
| stative                |                   30 / 412 | passed    | passed | passed, 4 warnings |
| @fluxdown/core         |                   33 / 452 | passed    | passed | passed, 6 warnings |
| @fluxdown/core-plugins |                 75 / 1,557 | passed    | passed | passed             |

The same 104 focused tests recorded 23 expected failures on baseline source
and all 104 passing on the fix. The stative and Core runtime export sets matched
the baseline, with 50 and 35 names. The Core Plugins package subpath map also
matched. Earlier verification caught a premature positional cleanup that closed
published blocks and flagged ES2023-only `toReversed()` in Core's ES2022 typing.
The final list retains previously published entries until owner disposal and the
Core transaction uses the workspace-compatible reverse helper. The optional
export probe initially tried an absent Core Plugins package-root entry and then
checked its actual subpath map.

[Package output](results/verification.log) ·
[Focused baseline output](results/regression-baseline.log) ·
[Focused integrated output](results/regression-optimized.log) ·
[Recovered typecheck error](results/recovered-core-typecheck.log)
