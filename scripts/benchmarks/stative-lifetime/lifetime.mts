import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpus, release, totalmem } from 'node:os';
import { setImmediate, setTimeout } from 'node:timers/promises';

import type { BlockCompilerConfig, CoreInputs, RendererClass } from '../../../packages/core/src';
import type {
  DestructibleTarget,
  IReadableClosure,
  StateClosureInputDescriptor,
  StateSubscriber,
} from '../../../packages/stative/src';
import { StateNode, StateObservers } from '../../../packages/stative/src/modules/__internal__';
import type { ObserveStateOptions } from '../../../packages/stative/src/modules/__internal__';

import { BaseRenderer, BlockItem, Core } from '../../../packages/core/src';
import {
  BaseStateClosure,
  D,
  Destructible,
  mapEachClosure,
  mapKeyedClosure,
  MutableState,
  once,
  ReactiveState,
  render,
  S,
  switchMapClosure,
  switchMapState,
  toClosure,
} from '../../../packages/stative/src';
import { countStateObservers } from '../../testing/state';

type Timings = {
  mount: number;
  update: number;
  unmount: number;
};

type Workload = ((round: number, sample: boolean) => Timings) & {
  liveObservers?: () => number;
};

const [scenario, runLabel, mode, roundsArg = '2000'] = process.argv.slice(2);
assert(mode === 'heap' || mode === 'gc', 'Choose heap or gc mode.');

const gc = globalThis.gc;
assert(gc, 'Run Node with --expose-gc.');

const weak = new Map<string, WeakRef<object>[]>();
const finalized = new Map<string, number>();
const registry = new FinalizationRegistry<string>((name) => {
  finalized.set(name, (finalized.get(name) ?? 0) + 1);
});

function track(name: string, target: object) {
  if (mode !== 'gc') {
    return;
  }

  const samples = weak.get(name) ?? [];
  if (!weak.has(name)) {
    weak.set(name, samples);
  }
  samples.push(new WeakRef(target));
  registry.register(target, name);
}

const payload = (id: number) => Array.from({ length: 2048 }, (_, index) => id + index);

type RendererNodes<T> =
  T extends RendererClass<infer Root, infer Element, infer Parent, number, {}>
    ? [Root, Element, Parent]
    : never;
type CoreNodes = RendererNodes<CoreInputs<number>['Renderer']>;

class NodeCountRenderer extends BaseRenderer<CoreNodes[0], CoreNodes[1], CoreNodes[2], number> {
  protected renderItem() {
    return 1;
  }
}

const settings: BlockCompilerConfig = {
  repair: false,
  repairEnding: false,
  footnote: false,
  tex: false,
  indentedCode: false,
  setextHeading: false,
  chunk: true,
};

function coreScenario(hold: boolean) {
  const renders = MutableState.of<CoreInputs<number>['renders']['value']['value']>([]);
  const held: object[] = [];

  return (round: number, sample: boolean): Timings => {
    const start = performance.now();
    const text = MutableState.of(`# Document ${round}\n\nFirst paragraph.\n\nTail`);
    const config = { ...settings, metadata: payload(round) };
    const build = MutableState.of<BlockCompilerConfig>(config);
    const inputs: StateClosureInputDescriptor<CoreInputs<number>> = {
      Renderer: D(NodeCountRenderer),
      text,
      build,
      patches: [],
      renders,
      mappers: [],
    };
    const core = render(S([Core<number>, inputs]));
    const output = core.value;
    const listener = output.subscribe(() => {});
    assert.equal(output.value.length, 3);
    const mounted = performance.now();

    text.next(text.value + ' with an **append**.');
    text.next(text.value + '\n\n- first\n- second');
    assert.equal(output.value.length, 4);
    text.next(`# Replacement ${round}\n\nA new tail.`);
    assert.equal(output.value.length, 2);
    const updated = performance.now();

    core.destroy();
    core.destroy();
    assert(listener.closed);
    assert(!text.closed);
    assert.equal(countStateObservers(text), 0);
    assert.equal(countStateObservers(build), 0);
    assert.equal(countStateObservers(renders), 0);
    const unmounted = performance.now();

    if (sample) {
      track('textState', text);
      track('buildConfig', config);
      track('coreClosure', core);
      if (hold) {
        held.push(core);
      }
    }

    return { mount: mounted - start, update: updated - mounted, unmount: unmounted - updated };
  };
}

class MeasuredItem extends BaseStateClosure<number[], number> {
  protected override get mode() {
    return 'owned' as const;
  }

  protected render() {
    const id = this.inputs;
    const value = payload(id);
    if (id >= 0) {
      track('payload', value);
    }
    return MutableState.of(value);
  }
}

function collectionScenario(keyed: boolean) {
  const source = MutableState.of<readonly number[]>([]);
  let round = -1;
  let trackObservers = false;
  if (mode === 'gc') {
    const add = StateObservers.prototype.add;
    StateObservers.prototype.add = function (...args: Parameters<typeof add>) {
      const observer = add.apply(this, args);
      if (trackObservers) {
        track('nativeObservers', observer);
      }
      return observer;
    };
  }
  const mapper = () => S([MeasuredItem, D(round)]);
  const closure = keyed ? mapKeyedClosure(source, mapper) : mapEachClosure(source, mapper);
  const listener = closure.value.subscribe(() => {});

  return (id: number, sample: boolean): Timings => {
    const start = performance.now();
    round = sample ? id : -1;
    trackObservers = sample;
    source.next([round]);
    trackObservers = false;
    const mounted = performance.now();
    assert.equal(closure.value.value[0][0], round);
    const updated = performance.now();
    source.next([]);
    assert.equal(closure.value.value.length, 0);
    assert(!listener.closed);
    const unmounted = performance.now();
    return { mount: mounted - start, update: updated - mounted, unmount: unmounted - updated };
  };
}

function liveOnceScenario() {
  const Component = once(({ input }: { input: number[] }) => ReactiveState.of(input.length));
  const handles: IReadableClosure<number>[] = [];

  return (id: number, sample: boolean): Timings => {
    const start = performance.now();
    const input = payload(id);
    const handle = render(S([Component, { input: D(input) }]));
    const mounted = performance.now();
    assert.equal(handle.value.value, input.length);
    const updated = performance.now();
    if (sample) {
      handles.push(handle);
      track('onceInput', input);
    } else {
      handle.destroy();
    }
    const unmounted = performance.now();
    return { mount: mounted - start, update: updated - mounted, unmount: unmounted - updated };
  };
}

function longLivedCoreScenario() {
  const text = MutableState.of('');
  const patches = MutableState.of<CoreInputs<number>['patches']['value']['value']>([]);
  const build = MutableState.of(settings);
  const core = render(
    S([
      Core<number>,
      { Renderer: D(NodeCountRenderer), text, patches, build, renders: [], mappers: [] },
    ]),
  );
  const output = core.value;
  const listener = output.subscribe(() => {});

  return (id: number, sample: boolean): Timings => {
    const start = performance.now();
    text.next(`# ${id}\n\nFirst\n\nSecond\n\nThird`);
    assert.equal(output.value.length, 4);
    const mounted = performance.now();
    const patch = { key: String(id), range: [0, 1] as [number, number], render: () => 1 };
    patches.next([patch]);
    text.next(text.value + ' **appended**');
    const updated = performance.now();
    patches.next([]);
    text.next('');
    assert.equal(output.value.length, 0);
    assert(!listener.closed);
    const unmounted = performance.now();
    if (sample) {
      track('retiredPatch', patch);
    }
    return { mount: mounted - start, update: updated - mounted, unmount: unmounted - updated };
  };
}

function failedListScenario(keyed: boolean): Workload {
  const held: object[] = [];
  const fault = new Error('expected list failure');
  let residualObservers = 0;
  class Failing extends MutableState<number> {
    override observe(_subscriber: StateSubscriber<number>, _options?: ObserveStateOptions): never {
      throw fault;
    }
  }
  class Child extends BaseStateClosure<
    number,
    { source: MutableState<number>; retained: number[] }
  > {
    protected render() {
      return this.inputs.source;
    }
  }

  const run = (id: number, sample: boolean): Timings => {
    const start = performance.now();
    const input = MutableState.of(keyed ? [1] : [0, 1]);
    const borrowed = MutableState.of(id);
    const retained = payload(id);
    let candidate: Child | undefined = new Child({ source: borrowed, retained });
    const makeChild = () => {
      const child = candidate!;
      candidate = undefined;
      return child;
    };
    const list = keyed
      ? mapKeyedClosure(input, (key) => (key === 1 ? makeChild() : new Failing({ initial: id })))
      : mapEachClosure(
          input,
          (_, index) => (index === 1 ? makeChild() : ReactiveState.of(0)),
          (prev, next) => {
            if (next === 2) throw fault;
            return prev === next;
          },
        );
    const output = list.value;
    let failure: unknown;
    output.subscribe({
      error: (error) => {
        failure = error;
      },
    });
    const mounted = performance.now();
    input.next([2]);
    assert.equal(failure, fault);
    const updated = performance.now();
    const observers = countStateObservers(borrowed);
    if (sample) {
      held.push(list);
      residualObservers += observers;
      track('retiredEntryPayload', retained);
    } else {
      list.destroy();
    }
    const unmounted = performance.now();
    return { mount: mounted - start, update: updated - mounted, unmount: unmounted - updated };
  };

  return Object.assign(run, { liveObservers: () => residualObservers });
}

function coreBlockSnapshotScenario(): Workload {
  const upstream = MutableState.of<CoreNodes[0]>({
    type: 'root',
    children: [{ type: 'text', value: 'abc' }],
  });
  const meta = MutableState.of({
    key: 'k',
    sourceText: 'abc',
    charStart: 0,
    charEnd: 3,
    currentIndex: 0,
    blockCount: 1,
  });
  const owner = new BlockItem({ source: toClosure(upstream), meta: toClosure(meta) });
  void owner.value.value;

  const run = (_id: number, sample: boolean): Timings => {
    const start = performance.now();
    const block = owner.fork();
    assert.equal(block.value.value.type, 'root');
    const mounted = performance.now();
    block.destroy();
    const unmounted = performance.now();
    assert.equal(block.length.value, 3);
    assert.equal(block.baseLength.value, 3);
    assert.equal(block.prevPrefixLength?.value, Infinity);
    const updated = performance.now();
    if (sample) {
      track('destroyedBlock', block);
    }
    return { mount: mounted - start, update: updated - unmounted, unmount: unmounted - mounted };
  };

  return Object.assign(run, { liveObservers: () => countStateObservers(upstream) });
}

function switchScenario() {
  const selection = MutableState.of<MutableState<number[]> | null>(null);
  const idle = MutableState.of<number[]>([]);
  const state = switchMapState(
    selection,
    (value) => value ?? idle,
    ([, value]) => value.length,
  );
  const closure = switchMapClosure(selection, (value) => value ?? idle);
  state.subscribe(() => {});
  closure.value.subscribe(() => {});

  return (id: number, sample: boolean): Timings => {
    const start = performance.now();
    const branch = MutableState.of(payload(id));
    selection.next(branch);
    assert.equal(state.value, 2048);
    const mounted = performance.now();
    const updatedPayload = payload(id + 1);
    branch.next(updatedPayload);
    assert.equal(closure.value.value, updatedPayload);
    const updated = performance.now();
    selection.next(null);
    assert.equal(state.value, 0);
    assert.equal(closure.value.value.length, 0);
    assert.equal(countStateObservers(branch), 0);
    const unmounted = performance.now();

    if (sample) {
      track('retiredState', branch);
      track('retiredPayload', updatedPayload);
      const node = StateNode.peek(branch);
      assert(node);
      track('retiredGraphNode', node);
    }
    return { mount: mounted - start, update: updated - mounted, unmount: unmounted - updated };
  };
}

function reentrantSwitchScenario(): Workload {
  const shared = MutableState.of<number[]>([]);

  const run = (id: number, sample: boolean): Timings => {
    const start = performance.now();
    const toggle = MutableState.of(false);
    const initial = MutableState.of(payload(id));
    const root: IReadableClosure<number[]> = switchMapClosure(toggle, (active) => {
      if (!active) {
        return initial;
      }
      root.destroy();
      return shared;
    });
    const output = root.value;
    const listener = output.subscribe(() => {});
    const mounted = performance.now();
    initial.next(payload(id + 1));
    assert.equal(output.value[0], id + 1);
    const updated = performance.now();
    toggle.next(true);
    root.destroy();
    assert(listener.closed);
    assert.equal(output.value[0], id + 1);
    const unmounted = performance.now();

    if (sample) {
      track('switchRoot', root);
      track('switchToggle', toggle);
      track('lastPublishedArray', output.value);
    }
    return { mount: mounted - start, update: updated - mounted, unmount: unmounted - updated };
  };

  return Object.assign(run, { liveObservers: () => countStateObservers(shared) });
}

class Owner extends Destructible {
  track(target: DestructibleTarget) {
    return this.clearable(target);
  }
}

function throwingTeardownScenario() {
  const owners: Owner[] = [];
  const failure = new Error('benchmark teardown failure');

  return (id: number, sample: boolean): Timings => {
    const start = performance.now();
    const owner = new Owner();
    const value = payload(id);
    owner.track(() => {
      throw failure;
    });
    owner.track(() => value.fill(0));
    const mounted = performance.now();
    const updated = performance.now();
    assert.throws(
      () => owner.destroy(),
      (error) => error === failure,
    );
    owner.destroy();
    const unmounted = performance.now();

    if (sample) {
      owners.push(owner);
      track('abandonedCleanupPayload', value);
    }
    return { mount: mounted - start, update: updated - mounted, unmount: unmounted - updated };
  };
}

const scenarios = {
  core: () => coreScenario(false),
  'core-held': () => coreScenario(true),
  list: () => collectionScenario(false),
  keyed: () => collectionScenario(true),
  switch: switchScenario,
  'switch-reentrant': reentrantSwitchScenario,
  'teardown-error': throwingTeardownScenario,
  'live-once': liveOnceScenario,
  'core-long-lived-churn': longLivedCoreScenario,
  'list-error': () => failedListScenario(false),
  'keyed-error': () => failedListScenario(true),
  'core-block-snapshot': coreBlockSnapshotScenario,
};

assert(Object.hasOwn(scenarios, scenario), 'Choose a benchmark scenario.');
assert(runLabel, 'Supply a run label.');
const rounds = Number(roundsArg);
assert(Number.isInteger(rounds) && rounds > 0);
const step: Workload = scenarios[scenario as keyof typeof scenarios]();

function median(values: readonly number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return (
    (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2
  );
}

async function sampleHeap() {
  const heap = [];
  for (let attempt = 0; attempt < 5; attempt++) {
    await setImmediate();
    gc!();
    if (attempt >= 2) {
      heap.push(process.memoryUsage().heapUsed);
    }
  }
  await setTimeout(20);
  return heap;
}

function write(record: object) {
  console.log(JSON.stringify(record));
}

const warmup = 200;
const interval = 250;
const phases = ['mount', 'update', 'unmount'] as const;
const timings = {
  mount: new Float64Array(rounds),
  update: new Float64Array(rounds),
  unmount: new Float64Array(rounds),
};
const samples: { round: number; heap: number }[] = [];

write({
  type: 'environment',
  scenario,
  runLabel,
  mode,
  rounds,
  warmup,
  interval,
  node: process.version,
  v8: process.versions.v8,
  platform: process.platform,
  architecture: process.arch,
  kernel: release(),
  cpu: cpus()[0].model,
  logicalCpus: cpus().length,
  ramBytes: totalmem(),
  execArgv: process.execArgv,
  head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  timestamp: new Date().toISOString(),
});

for (let round = 0; round < warmup; round++) {
  step(round, false);
}

for (let round = 0; round <= rounds; round++) {
  if (round > 0) {
    const timing = step(round, true);
    if (mode === 'heap') {
      for (const phase of phases) {
        timings[phase][round - 1] = timing[phase];
      }
    }
  }
  if (round % interval === 0 || round === rounds) {
    const heapUsedBytes = process.memoryUsage().heapUsed;
    const postGcHeapBytes = await sampleHeap();
    const heap = median(postGcHeapBytes);
    if (mode === 'heap') {
      samples.push({ round, heap });
    }
    const probes = Object.fromEntries(
      [...weak].map(([name, refs]) => [
        name,
        {
          sampled: refs.length,
          collected: refs.reduce((count, ref) => count + Number(ref.deref() === undefined), 0),
          finalized: finalized.get(name) ?? 0,
        },
      ]),
    );
    write({
      type: 'sample',
      round,
      ...(mode === 'heap' && { heapUsedBytes, postGcHeapBytes, medianPostGcHeapBytes: heap }),
      liveObservers: step.liveObservers?.(),
      probes,
    });
  }
}

if (mode === 'heap') {
  const steady = samples.filter(({ round }) => round >= 500);
  const meanRound = steady.reduce((sum, sample) => sum + sample.round, 0) / steady.length;
  const meanHeap = steady.reduce((sum, sample) => sum + sample.heap, 0) / steady.length;
  const variance = steady.reduce((sum, sample) => sum + (sample.round - meanRound) ** 2, 0);
  const covariance = steady.reduce(
    (sum, sample) => sum + (sample.round - meanRound) * (sample.heap - meanHeap),
    0,
  );

  const totalMs = phases.reduce(
    (sum, phase) => sum + timings[phase].reduce((total, time) => total + time, 0),
    0,
  );
  const phaseMs = Object.fromEntries(
    phases.map((phase) => {
      const values = [...timings[phase]].sort((a, b) => a - b);
      return [phase, { p50: median(values), p95: values[Math.ceil(values.length * 0.95) - 1] }];
    }),
  );

  write({
    type: 'summary',
    rounds,
    phasesMs: phaseMs,
    totalMs,
    roundsPerSecond: (rounds * 1000) / totalMs,
    steadySlopeBytesPerRound: variance > 0 ? covariance / variance : null,
  });
}
