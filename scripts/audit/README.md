# T5 sanitizer and AST audit

These fixtures cover inert HTML and HAST policy checks, Markdown retention, visible-range boundaries, graph cloning and comparison, and mutation-aware MDAST traversal. Assertions inspect AST data in Node. They do not navigate to fixture URLs, decode image bytes, or run DOM handlers.

## Corpus and same-revision comparison

- `scripts/benchmarks/t5-security-boundary-matrix.ts` is the Antigravity corpus of 100 rejection, 32 legal-content, and 26 boundary cases. Source IDs are retained. Executable fixture text was replaced with inert markers. The historical ID `compare-customizer-called-once` now asserts the origin/main keyed-then-binary fallback, verified by a separate probe with an observable result.
- The Jest cases with `reject /`, `retain /`, and `boundary /` prefixes are the Codex corpus. The iframe attribute assertions use the explicit fallback so they still exercise attributes under the integrated tag policy. The seeded mixed-grapheme check uses `0x74c0de`.
- Jest cases prefixed `cross /` cover the integration-specific probes. Existing tests and these probes are counted separately. Matrix totals are independent. A false positive is failure to retain a legal-content fixture.

Copy the same fixtures into an origin/main checkout. Keep production source from each respective revision. The baseline Jest run is expected to exit with status 1 when assertions reproduce existing behavior.

```bash
candidate="$PWD"
baseline_commit=aeebe524ea78c1e53998a74400aed1e63cedc632
scratch=$(mktemp -d)
baseline="$scratch/baseline"
results="$scratch/results"
mkdir -p "$results"
git worktree add --detach "$baseline" "$baseline_commit"

fixtures=(
  packages/core-plugins/src/plugins/rehype/__tests__/sanitizer-matrix.test.ts
  packages/core-plugins/src/plugins/rehype/__tests__/t5-integration.test.ts
  packages/hast/src/__tests__/audit-boundaries.test.ts
  packages/utils/src/__tests__/audit-boundaries.test.ts
  packages/mdast/src/__tests__/process.test.ts
)
for fixture in "${fixtures[@]}" scripts/audit/hast-streaming-bench.ts \
  scripts/benchmarks/t5-security-boundary-matrix.ts scripts/benchmarks/t5-hast-perf-bench.ts; do
  mkdir -p "$baseline/${fixture%/*}"
  cp "$fixture" "$baseline/$fixture"
  cmp "$fixture" "$baseline/$fixture"
done

(cd "$baseline" && pnpm install --frozen-lockfile)
pnpm install --frozen-lockfile

for revision in baseline candidate; do
  if [ "$revision" = baseline ]; then checkout="$baseline"; else checkout="$candidate"; fi
  (cd "$checkout" && pnpm exec tsx scripts/benchmarks/t5-security-boundary-matrix.ts --json) \
    > "$results/$revision-antigravity-matrix.json"
  status=0
  (cd "$checkout" && pnpm exec jest --config jest.config.ts \
    --selectProjects core-plugins hast mdast utils --runInBand --json \
    --outputFile "$results/$revision-codex-matrix.json" --runTestsByPath "${fixtures[@]}") \
    > "$results/$revision-codex-matrix.log" 2>&1 || status=$?
  printf '%s %s\n' "$revision" "$status"
done

node scripts/audit/summarize-matrix.mjs \
  "$results/baseline-codex-matrix.json" "$results/candidate-codex-matrix.json"
```

## Timing and package verification

Run with the repository-pinned Node version and pnpm. Each script times batches with `performance.now()` and reports milliseconds per operation. An operation can be a batch of prefixes or windows as indicated by its workload name. Keep the two scripts' results separate. The Codex script has fixed fixtures, three warmup batches, nine timed batches, and nearest-rank p90. The Antigravity script uses seed `20261206`, specifies warmup and iteration counts per workload, and uses floor-ranked p95. Both emit the individual batch means. The cold runners allocate a new projection per operation.

```bash
for script in scripts/audit/hast-streaming-bench.ts scripts/benchmarks/t5-hast-perf-bench.ts; do
  name=${script##*/}
  (cd "$baseline" && pnpm exec tsx "$script" --json) > "$results/baseline-$name.json"
  (cd "$candidate" && pnpm exec tsx "$script" --json) > "$results/candidate-$name.json"
  (cd "$candidate" && pnpm exec tsx "$script" --json) > "$results/candidate-repeat-$name.json"
  (cd "$baseline" && pnpm exec tsx "$script" --json) > "$results/baseline-repeat-$name.json"
done

for task in test typecheck build; do
  pnpm --filter @fluxdown/utils --filter @fluxdown/mdast --filter @fluxdown/hast \
    --filter @fluxdown/core-plugins --filter @fluxdown/core --workspace-concurrency=2 run "$task"
done
```
