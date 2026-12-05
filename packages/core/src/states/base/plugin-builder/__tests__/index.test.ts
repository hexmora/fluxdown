import type {
  IBasePluginConfig,
  IPluggable,
  IPluginWithConfig,
  PluginClass,
} from '@fluxdown/types';

import { PluginPriority } from '@fluxdown/types';
import { isArray } from 'lodash-es';
import { BehaviorSubject, type Subscription } from 'rxjs';
import { batch, D, MutableState, render, S, toReactiveState } from 'stative';

import { buildPluggables, isPluggableEqual, PluginBuilder } from '..';
import { countStateObservers } from '../../../../../../../scripts/testing/state';

interface TestPluginConfig extends IBasePluginConfig {
  label?: string;
  nested?: {
    enabled: boolean;
  };
}

interface TestPlugin extends IPluginWithConfig {
  readonly key: string;
  config: TestPluginConfig;
  destroy: () => void;
}

const assertType = <T>(_value: T) => undefined;

const createPluginClass = (
  key: string,
  onConstruct: (config: unknown) => void,
  onDestroy: () => void = () => undefined,
): PluginClass<TestPlugin, unknown> => {
  const pluginKey = key;

  return class implements TestPlugin {
    static readonly key = pluginKey;

    readonly key = pluginKey;

    config: TestPluginConfig;

    destroy = jest.fn(onDestroy);

    constructor(config: unknown = {}) {
      onConstruct(config);
      this.config = config as TestPluginConfig;
    }
  };
};

const setupBuilder = (initialPlugins: IPluggable<TestPlugin, unknown>[], sort = true) => {
  const pluginsSubject = new BehaviorSubject(initialPlugins);
  const plugins = toReactiveState(pluginsSubject);
  const closure = render(S([PluginBuilder<TestPlugin>, { plugins, sort: D(sort) }]));

  return { closure, plugins, pluginsSubject };
};

const findPlugin = (plugins: TestPlugin[], key: string) => {
  return plugins.find((plugin) => plugin.key === key);
};

describe('PluginBuilder', () => {
  test('compares plugin classes by reference and tuple options deeply', () => {
    const PluginA = createPluginClass('same-key', jest.fn());
    const ReplacementPluginA = createPluginClass('same-key', jest.fn());

    expect(isPluggableEqual(PluginA, PluginA)).toBe(true);
    expect(isPluggableEqual(PluginA, ReplacementPluginA)).toBe(false);
    expect(
      isPluggableEqual(
        [PluginA, { nested: { enabled: true } }],
        [PluginA, { nested: { enabled: true } }],
      ),
    ).toBe(true);
    expect(
      isPluggableEqual(
        [PluginA, { nested: { enabled: true } }],
        [PluginA, { nested: { enabled: false } }],
      ),
    ).toBe(false);
    expect(
      isPluggableEqual(
        [PluginA, { nested: { enabled: true } }],
        [ReplacementPluginA, { nested: { enabled: true } }],
      ),
    ).toBe(false);
  });

  test('compares lifecycle inputs by identity without reading their lazy values', () => {
    const Plugin = createPluginClass('plugin', jest.fn());
    const destroy = jest.fn();
    const read = jest.fn();
    const source = {
      destroy,
      get value() {
        read();

        throw new Error('The comparer must not read closure values.');
      },
    };
    const other = {
      destroy,
      get value() {
        return source.value;
      },
    };

    expect(isPluggableEqual([Plugin, { source }], [Plugin, { source }])).toBe(true);
    expect(isPluggableEqual([Plugin, { source }], [Plugin, { source: other }])).toBe(false);
    expect(read).not.toHaveBeenCalled();
  });

  test('does not read options when pluggables are the same reference', () => {
    const Plugin = createPluginClass('same-reference', jest.fn());

    const tuple = new Proxy<[PluginClass<TestPlugin, unknown>, unknown]>([Plugin, {}], {
      get: () => {
        throw new Error('Unexpected tuple access.');
      },
    });

    expect(isPluggableEqual(tuple, tuple)).toBe(true);
  });

  test('buildPluggables returns one instance or an array based on argument count', () => {
    const PluginA = createPluginClass('a', jest.fn());
    const PluginB = createPluginClass('b', jest.fn());

    const empty = buildPluggables<TestPlugin>();
    const single = buildPluggables(PluginA);
    const multiple = buildPluggables(PluginA, PluginB);

    assertType<TestPlugin[]>(empty);
    assertType<TestPlugin>(single);
    assertType<TestPlugin[]>(multiple);
    expect(empty).toEqual([]);
    expect(isArray(single)).toBe(false);
    expect(single.key).toBe('a');
    expect(multiple.map((plugin) => plugin.key)).toEqual(['a', 'b']);
  });

  test('lazily builds bare and tuple plugins with embedded options', () => {
    const constructA = jest.fn();
    const constructB = jest.fn();
    const PluginA = createPluginClass('a', constructA);
    const PluginB = createPluginClass('b', constructB);
    const optionsA = { label: 'configured' };
    const { closure } = setupBuilder([[PluginA, optionsA], PluginB]);

    expect(constructA).not.toHaveBeenCalled();
    expect(constructB).not.toHaveBeenCalled();

    const [pluginA, pluginB] = closure.value.value;

    expect(constructA).toHaveBeenCalledTimes(1);
    expect(constructA).toHaveBeenCalledWith(optionsA);
    expect(constructB).toHaveBeenCalledTimes(1);
    expect(pluginA?.config).toBe(optionsA);
    expect(pluginB?.config).toEqual({});
  });

  test('skips disabled plugins and retires instances when toggled off', () => {
    const construct = jest.fn();
    const Plugin = createPluginClass('optional', construct);
    const { closure, plugins, pluginsSubject } = setupBuilder([[Plugin, { disabled: true }]]);

    expect(closure.value.value).toEqual([]);
    expect(construct).not.toHaveBeenCalled();

    pluginsSubject.next([[Plugin, { disabled: false }]]);

    const [instance] = closure.value.value;

    expect(construct).toHaveBeenCalledTimes(1);

    pluginsSubject.next([[Plugin, { disabled: true }]]);

    expect(closure.value.value).toEqual([]);
    expect(instance?.destroy).toHaveBeenCalledTimes(1);

    pluginsSubject.next([Plugin]);

    const [replacement] = closure.value.value;

    expect(replacement).not.toBe(instance);
    expect(construct).toHaveBeenCalledTimes(2);

    closure.destroy();

    expect(instance?.destroy).toHaveBeenCalledTimes(1);
    expect(replacement?.destroy).toHaveBeenCalledTimes(1);

    plugins.destroy();
    pluginsSubject.complete();
  });

  test('destroys already constructed plugins when a later constructor fails', () => {
    const destroy = jest.fn();
    const failure = new Error('Failed to construct the next plugin.');
    const PluginA = createPluginClass('a', jest.fn(), destroy);
    const PluginB = createPluginClass('b', () => {
      throw failure;
    });
    const { closure, plugins, pluginsSubject } = setupBuilder([PluginA, PluginB]);

    expect(() => closure.value).toThrow(failure);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(countStateObservers(plugins)).toBe(0);
    expect(plugins.closed).toBe(false);
    expect(pluginsSubject.isStopped).toBe(false);

    closure.destroy();

    expect(destroy).toHaveBeenCalledTimes(1);

    plugins.destroy();
    pluginsSubject.complete();
  });

  test('reuses instances when reordered tuples have deeply equal options', () => {
    const constructA = jest.fn();
    const constructB = jest.fn();
    const PluginA = createPluginClass('a', constructA);
    const PluginB = createPluginClass('b', constructB);
    const { closure, pluginsSubject } = setupBuilder([
      [PluginA, { nested: { enabled: true } }],
      [PluginB, { label: 'b' }],
    ]);
    const [initialA, initialB] = closure.value.value;

    pluginsSubject.next([
      [PluginB, { label: 'b' }],
      [PluginA, { nested: { enabled: true } }],
    ]);

    expect(closure.value.value).toEqual([initialB, initialA]);
    expect(constructA).toHaveBeenCalledTimes(1);
    expect(constructB).toHaveBeenCalledTimes(1);
  });

  test('publishes reused instances for equivalent source emissions', () => {
    const Plugin = createPluginClass('plugin', jest.fn());
    const { closure, pluginsSubject } = setupBuilder([[Plugin, { nested: { enabled: true } }]]);
    const [instance] = closure.value.value;
    const next = jest.fn();

    closure.value.subscribe(next);

    next.mockClear();

    pluginsSubject.next([[Plugin, { nested: { enabled: true } }]]);

    expect(closure.value.value).toEqual([instance]);
    expect(next).toHaveBeenCalledTimes(1);
  });

  test('keeps source pluggables paired across sorting and replaces only changed options', () => {
    const constructLow = jest.fn();
    const constructHigh = jest.fn();
    const PluginLow = createPluginClass('low', constructLow);
    const PluginHigh = createPluginClass('high', constructHigh);
    const { closure, pluginsSubject } = setupBuilder([
      [PluginLow, { label: 'low:1', priority: 1 }],
      [PluginHigh, { label: 'high', priority: -1 }],
    ]);
    const initial = closure.value.value;
    const initialLow = findPlugin(initial, 'low');
    const initialHigh = findPlugin(initial, 'high');

    expect(initial.map((plugin) => plugin.key)).toEqual(['high', 'low']);

    pluginsSubject.next([
      [PluginLow, { label: 'low:2', priority: 1 }],
      [PluginHigh, { label: 'high', priority: -1 }],
    ]);

    const current = closure.value.value;
    const currentLow = findPlugin(current, 'low');
    const currentHigh = findPlugin(current, 'high');

    expect(current.map((plugin) => plugin.key)).toEqual(['high', 'low']);
    expect(currentLow).not.toBe(initialLow);
    expect(currentLow?.config.label).toBe('low:2');
    expect(currentHigh).toBe(initialHigh);
    expect(initialLow?.destroy).toHaveBeenCalledTimes(1);
    expect(initialHigh?.destroy).not.toHaveBeenCalled();
    expect(constructLow).toHaveBeenCalledTimes(2);
    expect(constructHigh).toHaveBeenCalledTimes(1);
  });

  test('can preserve declaration order when sorting is disabled', () => {
    const PluginLow = createPluginClass('low', jest.fn());
    const PluginHigh = createPluginClass('high', jest.fn());
    const { closure } = setupBuilder(
      [
        [PluginLow, { priority: 1 }],
        [PluginHigh, { priority: -1 }],
      ],
      false,
    );

    expect(closure.value.value.map((plugin) => plugin.key)).toEqual(['low', 'high']);
  });

  test('tuple priorities override class metadata without changing shared configuration', () => {
    const config = Object.freeze({ priority: PluginPriority.High, label: 'metadata' });

    class ConfiguredPlugin implements TestPlugin {
      static readonly key = 'configured';

      readonly key = ConfiguredPlugin.key;

      readonly config = config;

      readonly destroy = jest.fn();

      constructor(readonly options: { label: string }) {}
    }

    const options = { label: 'options', priority: PluginPriority.Default };

    const pluggable: IPluggable<ConfiguredPlugin, { label: string }> = [ConfiguredPlugin, options];

    const Middle = createPluginClass('middle', jest.fn());

    const { closure, pluginsSubject } = setupBuilder([pluggable, Middle]);

    const [instance] = closure.value.value;

    expect(instance?.config).toEqual({ priority: PluginPriority.Default, label: 'metadata' });

    expect((instance as ConfiguredPlugin).options).toBe(options);

    expect(config.priority).toBe(PluginPriority.High);

    pluginsSubject.next([
      [ConfiguredPlugin, { label: 'options', priority: PluginPriority.Low }],
      Middle,
    ]);

    expect(closure.value.value.map((plugin) => plugin.key)).toEqual(['middle', 'configured']);

    expect(instance?.destroy).toHaveBeenCalledTimes(1);

    pluginsSubject.next([[ConfiguredPlugin, { label: 'options', priority: undefined }], Middle]);

    expect(closure.value.value.map((plugin) => plugin.key)).toEqual(['configured', 'middle']);

    expect(closure.value.value[0]?.config).toBe(config);

    closure.destroy();
  });

  test('overrides getter metadata for the configured instance and preserves other instances', () => {
    const config = Object.freeze({ priority: PluginPriority.Low, label: 'getter' });

    class GetterPlugin implements TestPlugin {
      static readonly key = 'getter';

      readonly key = GetterPlugin.key;

      readonly destroy = jest.fn();

      get config() {
        return config;
      }
    }

    const Middle = createPluginClass('middle', jest.fn());

    const { closure } = setupBuilder([
      GetterPlugin,
      [GetterPlugin, { priority: PluginPriority.High }],
      Middle,
    ]);

    const [configured, middle, original] = closure.value.value;

    expect(configured?.config).toEqual({ priority: PluginPriority.High, label: 'getter' });

    expect(middle?.key).toBe('middle');

    expect(original?.config).toBe(config);

    expect(configured).not.toBe(original);

    closure.destroy();

    expect(configured?.destroy).toHaveBeenCalledTimes(1);

    expect(original?.destroy).toHaveBeenCalledTimes(1);
  });

  test('replaces changed classes and retires removed/current instances once', () => {
    const constructA = jest.fn();
    const constructReplacementA = jest.fn();
    const constructB = jest.fn();
    const PluginA = createPluginClass('a', constructA);
    const ReplacementPluginA = createPluginClass('a', constructReplacementA);
    const PluginB = createPluginClass('b', constructB);
    const { closure, pluginsSubject } = setupBuilder([
      [PluginA, { label: 'a' }],
      [PluginB, { label: 'b' }],
    ]);
    const [initialA, initialB] = closure.value.value;

    pluginsSubject.next([
      [ReplacementPluginA, { label: 'a' }],
      [PluginB, { label: 'b' }],
    ]);

    const [replacementA, reusedB] = closure.value.value;

    expect(replacementA).not.toBe(initialA);
    expect(reusedB).toBe(initialB);
    expect(initialA?.destroy).toHaveBeenCalledTimes(1);
    expect(initialB?.destroy).not.toHaveBeenCalled();

    pluginsSubject.next([[ReplacementPluginA, { label: 'a' }]]);

    expect(initialB?.destroy).toHaveBeenCalledTimes(1);

    closure.destroy();
    closure.destroy();

    expect(replacementA?.destroy).toHaveBeenCalledTimes(1);
    expect(initialA?.destroy).toHaveBeenCalledTimes(1);
    expect(initialB?.destroy).toHaveBeenCalledTimes(1);
    expect(constructA).toHaveBeenCalledTimes(1);
    expect(constructReplacementA).toHaveBeenCalledTimes(1);
    expect(constructB).toHaveBeenCalledTimes(1);
  });

  test('destroys instances and subscriptions without destroying caller input', () => {
    const Plugin = createPluginClass('plugin', jest.fn());
    const { closure, plugins } = setupBuilder([Plugin]);
    const [instance] = closure.value.value;

    expect(countStateObservers(plugins)).toBeGreaterThan(0);

    closure.destroy();

    expect(instance?.destroy).toHaveBeenCalledTimes(1);
    expect(plugins.closed).toBe(false);
    expect(countStateObservers(plugins)).toBe(0);

    plugins.destroy();
  });

  test.each(['unmount', 'replace'] as const)(
    'cleans up all uncached plugins on %s even when one throws',
    (operation) => {
      const events = MutableState.of(0);
      const failure = new Error('Plugin teardown failed.');
      const receive = jest.fn();
      let listener: Subscription;
      const Throwing = createPluginClass('throwing', jest.fn(), () => {
        throw failure;
      });
      const Listening = createPluginClass(
        'listening',
        () => {
          listener = events.subscribe(receive);
        },
        () => listener.unsubscribe(),
      );
      const plugins = MutableState.of<IPluggable<TestPlugin, unknown>[]>([Throwing, Listening]);
      const closure = render(S([PluginBuilder<TestPlugin>, { plugins, sort: D(false) }]));
      const [throwing, listening] = closure.value.value;

      events.next(1);
      if (operation === 'unmount') {
        expect(() => closure.destroy()).toThrow(failure.message);
      } else {
        expect(() => batch(() => plugins.next([]))).toThrow(failure);
      }
      expect(() => closure.destroy()).not.toThrow();

      expect(throwing.destroy).toHaveBeenCalledTimes(1);
      expect(listening.destroy).toHaveBeenCalledTimes(1);
      expect(countStateObservers(events)).toBe(0);
      events.next(2);
      expect(receive.mock.calls).toEqual([[0], [1]]);

      events.destroy();
      plugins.destroy();
    },
  );

  test('destroys current instances after a plugin source error', () => {
    const Plugin = createPluginClass('plugin', jest.fn());
    const { closure, plugins, pluginsSubject } = setupBuilder([Plugin]);
    const error = jest.fn();
    const reason = new Error('failed');

    closure.value.subscribe({ error });

    const [instance] = closure.value.value;

    pluginsSubject.error(reason);

    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(reason);
    expect(() => closure.destroy()).not.toThrow();
    expect(instance?.destroy).toHaveBeenCalledTimes(1);

    plugins.destroy();
  });

  test('publishes the replacement and propagates the first original retirement error', () => {
    const first = new Error('first failure');
    const destroySecond = jest.fn(() => {
      throw new Error('second failure');
    });
    const destroyFirst = jest.fn(() => {
      throw first;
    });
    const destroyReplacement = jest.fn();
    const A = createPluginClass('a', jest.fn(), destroyFirst);
    const B = createPluginClass('b', jest.fn(), destroySecond);
    const Next = createPluginClass('next', jest.fn(), destroyReplacement);
    const plugins = MutableState.of<IPluggable<TestPlugin, unknown>[]>([A, B]);
    const closure = render(S([PluginBuilder<TestPlugin>, { plugins, sort: D(false) }]));
    const output = closure.value;
    const published = jest.fn();
    output.subscribe(published);

    const [error] = (() => {
      try {
        batch(() => plugins.next([Next]));
        return [];
      } catch (failure) {
        return [failure];
      }
    })();

    expect(error).toBe(first);
    expect(output.value.map(({ key }) => key)).toEqual(['next']);
    expect(published).toHaveBeenLastCalledWith(output.value);

    closure.destroy();

    expect(destroyFirst).toHaveBeenCalledTimes(1);
    expect(destroySecond).toHaveBeenCalledTimes(1);
    expect(destroyReplacement).toHaveBeenCalledTimes(1);
  });

  test('cleans old and unpublished plugins once when construction destroys the owner', () => {
    const destroyOld = jest.fn();
    const destroyNew = jest.fn();
    const Old = createPluginClass('old', jest.fn(), destroyOld);
    const Next = createPluginClass('next', () => closure.destroy(), destroyNew);
    const plugins = MutableState.of<IPluggable<TestPlugin, unknown>[]>([Old]);
    const closure = render(S([PluginBuilder<TestPlugin>, { plugins, sort: D(false) }]));
    const output = closure.value;
    const listener = output.subscribe(() => {});

    expect(() => batch(() => plugins.next([Next]))).not.toThrow();
    closure.destroy();

    expect(output.value.map(({ key }) => key)).toEqual(['old']);
    expect(listener.closed).toBe(true);
    expect([destroyOld.mock.calls.length, destroyNew.mock.calls.length]).toEqual([1, 1]);
    expect(countStateObservers(plugins)).toBe(0);
  });

  test('destroying before initialization constructs no plugins', () => {
    const construct = jest.fn();
    const Plugin = createPluginClass('plugin', construct);
    const { closure } = setupBuilder([Plugin]);

    closure.destroy();
    closure.destroy();

    expect(construct).not.toHaveBeenCalled();
    expect(() => closure.value).toThrow('Cannot set up a destroyed state closure.');
  });
});
