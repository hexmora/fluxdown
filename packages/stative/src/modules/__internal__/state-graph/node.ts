import { has, noop } from '../utils';
import { StateBatch } from './batch';
import { StateContext } from './context';
import { StateLinks } from './links';

type StateUpdate = () => void;

type DependencyFrame = {
  node: StateNode;
  dependencies: MapIterator<StateLinks<StateNode>>;
};

type StateNodeCarrier = {
  __stateNode?: StateNode | null;
};

/** Dependencies describe notification order; dirty nodes are pulled before publication. */
export class StateNode {
  private static readonly nodes = /*#__PURE__*/ new WeakMap<object, StateNode>();

  static get(state: object): StateNode {
    if (has(state, '__stateNode')) {
      const carrier = state as StateNodeCarrier;

      return (carrier.__stateNode ??= new StateNode());
    }

    let node = this.nodes.get(state);

    if (!node) {
      node = new StateNode();

      this.nodes.set(state, node);
    }

    return node;
  }

  static peek(state: object): StateNode | undefined {
    if (has(state, '__stateNode')) {
      return (state as StateNodeCarrier).__stateNode ?? undefined;
    }

    return this.nodes.get(state);
  }

  /** Transparent lifetime views share their source's publication order. */
  static alias(state: object, source: object) {
    const target = this.get(source);

    if (has(state, '__stateNode')) {
      (state as StateNodeCarrier).__stateNode = target;

      return;
    }

    this.nodes.set(state, target);
  }

  /** Frozen borrowed views must not retain their source's live dependency graph. */
  static clearAlias(state: object) {
    if (has(state, '__stateNode')) {
      (state as StateNodeCarrier).__stateNode = null;

      return;
    }

    this.nodes.delete(state);
  }

  private readonly links: StateLinks<StateNode> = new StateLinks(this);

  private dirty = false;

  private settling = false;

  private disposed = false;

  private update: StateUpdate | null = null;

  dependOn(source: StateNode, { ordering = false }: { ordering?: boolean } = {}): () => void {
    if (source === this || source.disposed || this.disposed) {
      return noop;
    }

    this.links.connect(source.links, ordering);

    if (source.dirty || source.needsSettle()) {
      this.invalidate();
    }

    let connected = true;

    return () => {
      if (!connected) {
        return;
      }

      connected = false;

      this.links.disconnect(source.links, ordering);
    };
  }

  private invalidate() {
    if (this.dirty || this.disposed) {
      return;
    }

    this.dirty = true;

    if (this.links.targets.size === 0) {
      return;
    }

    const pending: StateNode[] = [this];

    for (let index = 0; index < pending.length; index++) {
      for (const [links, dependency] of pending[index].links.targets) {
        const { node } = links;

        if (dependency.normal === 0 || node.dirty || node.disposed) {
          continue;
        }

        node.dirty = true;

        pending.push(node);
      }
    }
  }

  schedule(update: StateUpdate) {
    if (this.disposed) {
      return;
    }

    this.update = update;

    this.invalidate();

    StateBatch.enqueue(this);
  }

  private needsSettle() {
    if (this.settling || this.disposed) {
      return false;
    }

    if (this.dirty) {
      return true;
    }

    const barrier = this.links.barrier?.node;

    if (barrier?.dirty && !barrier.settling && !barrier.disposed) {
      return true;
    }

    if (this.links.barriers) {
      for (const { node } of this.links.barriers.keys()) {
        if (node.dirty && !node.settling && !node.disposed) {
          return true;
        }
      }
    }

    return false;
  }

  private enter(): DependencyFrame {
    this.settling = true;

    return { node: this, dependencies: this.links.sources.keys() };
  }

  private getDependencyStatus(stack: DependencyFrame[]): 'ready' | 'pending' | 'blocked' {
    for (const source of this.links.sources.keys()) {
      const dependency = source.node;

      // A reentrant read cannot publish past an upstream callback still delivering a value.
      if (
        dependency.dirty &&
        dependency.settling &&
        !stack.some((frame) => frame.node === dependency)
      ) {
        return 'blocked';
      }

      if (dependency.needsSettle()) {
        return 'pending';
      }
    }

    return 'ready';
  }

  private publish() {
    const update = this.update;

    this.update = null;

    this.dirty = false;

    StateBatch.dequeue(this);

    if (update) {
      StateContext.run(this, update);
    }
  }

  settle() {
    if (!this.needsSettle()) {
      return;
    }

    if (this.links.sources.size === 0) {
      this.settling = true;

      try {
        while (this.dirty && this.links.sources.size === 0) {
          this.publish();
        }

        if (!this.dirty) {
          return;
        }
      } finally {
        this.settling = false;
      }
    }

    const stack = [this.enter()];

    try {
      while (stack.length > 0) {
        const frame = stack[stack.length - 1];

        const source = frame.dependencies.next();

        if (!source.done) {
          if (source.value.node.needsSettle()) {
            stack.push(source.value.node.enter());
          }

          continue;
        }

        const node = frame.node;

        // An upstream callback may have written a dependency already visited by this frame.
        const status = node.getDependencyStatus(stack);

        if (status === 'blocked') {
          return;
        }

        if (status === 'pending') {
          frame.dependencies = node.links.sources.keys();

          continue;
        }

        node.publish();

        if (node.dirty) {
          frame.dependencies = node.links.sources.keys();

          continue;
        }

        node.settling = false;

        stack.pop();
      }
    } finally {
      for (const frame of stack) {
        frame.node.settling = false;
      }
    }
  }

  destroy() {
    this.disposed = true;

    this.update = null;

    this.dirty = false;

    StateBatch.dequeue(this);

    this.links.destroy();
  }
}
