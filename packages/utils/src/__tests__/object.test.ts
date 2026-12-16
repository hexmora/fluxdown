import { defaults, defaultsBy, merge, set } from '../object';

afterEach(() => {
  Reflect.deleteProperty(Object.prototype, 'polluted');
});

describe('defaultsBy', () => {
  test('returns a fresh shallow-defaulted object without mutating either input', () => {
    const value = { enabled: true, label: undefined };
    const source = { enabled: false, label: 'default' };
    const result = defaultsBy(value, source);

    expect(result).toEqual({ enabled: true, label: 'default' });
    expect(result).not.toBe(value);
    expect(result).not.toBe(source);
    expect(value).toEqual({ enabled: true, label: undefined });
    expect(source).toEqual({ enabled: false, label: 'default' });
  });
});

describe('prototype pollution guards', () => {
  test('blocks unsafe set paths without polluting prototypes', () => {
    const unsafePaths: Array<string | string[]> = [
      '__proto__',
      '__proto__.polluted',
      'constructor',
      'constructor.prototype.polluted',
      'prototype',
      'safe.constructor.prototype.polluted',
      'safe.prototype.polluted',
      ['__proto__', 'polluted'],
      ['constructor', 'prototype', 'polluted'],
      ['prototype', 'polluted'],
    ];

    for (const path of unsafePaths) {
      const target: Record<string, unknown> = {};
      const result = set(target, path, true);

      expect(result).toBe(target);
      expect(target).toEqual({});
      expect(Object.hasOwn(target, '__proto__')).toBe(false);
      expect(Object.hasOwn(target, 'constructor')).toBe(false);
      expect(Object.hasOwn(target, 'prototype')).toBe(false);
      expect((Object.prototype as Record<string, unknown>).polluted).toBeUndefined();

      set(target, ['safe', 'value'], 1);
      expect(target).toEqual({ safe: { value: 1 } });
    }
  });

  test('blocks unsafe merge keys without polluting prototypes', () => {
    const rawProtoPayload = JSON.parse('{"__proto__":{"polluted":true}}') as Record<
      string,
      unknown
    >;
    const jsonPayload = JSON.parse(
      '{"__proto__":{"polluted":true},"nested":{"__proto__":{"polluted":true},"fromJson":true},"safe":{"ok":true}}',
    ) as Record<string, unknown>;
    const unsafePayload = {
      constructor: { prototype: { polluted: true } },
      prototype: { polluted: true },
      nested: {
        constructor: { prototype: { polluted: true } },
        keep: true,
        prototype: { polluted: true },
      },
    };
    const target: Record<string, unknown> = { existing: true };
    const result = merge(target, rawProtoPayload, jsonPayload, unsafePayload);

    expect(result).toBe(target);
    expect(target).toEqual({
      existing: true,
      nested: { fromJson: true, keep: true },
      safe: { ok: true },
    });
    expect(Object.hasOwn(target, '__proto__')).toBe(false);
    expect(Object.hasOwn(target, 'constructor')).toBe(false);
    expect(Object.hasOwn(target, 'prototype')).toBe(false);

    const nested = target.nested as Record<string, unknown>;

    expect(Object.hasOwn(nested, '__proto__')).toBe(false);
    expect(Object.hasOwn(nested, 'constructor')).toBe(false);
    expect(Object.hasOwn(nested, 'prototype')).toBe(false);
    expect((Object.prototype as Record<string, unknown>).polluted).toBeUndefined();
  });

  test('blocks unsafe defaults keys without polluting prototypes', () => {
    const jsonPayload = JSON.parse('{"__proto__":{"polluted":true},"safe":true}') as Record<
      string,
      unknown
    >;
    const result = defaults(
      {},
      jsonPayload,
      {
        constructor: { prototype: { polluted: true } },
        prototype: { polluted: true },
      },
    );

    expect(result).toEqual({ safe: true });
    expect(Object.hasOwn(result, '__proto__')).toBe(false);
    expect(Object.hasOwn(result, 'constructor')).toBe(false);
    expect(Object.hasOwn(result, 'prototype')).toBe(false);
    expect((Object.prototype as Record<string, unknown>).polluted).toBeUndefined();
  });

  test('merges circular plain objects into the target', () => {
    type CircularRecord = Record<string, unknown> & {
      peer?: CircularRecord;
      self?: CircularRecord;
    };

    const selfReferential: CircularRecord = { name: 'self' };

    selfReferential.self = selfReferential;

    const selfMerged = merge({}, selfReferential) as CircularRecord;

    expect(selfMerged.name).toBe('self');
    expect(selfMerged.self).toBe(selfMerged);

    const first: CircularRecord = { name: 'first' };
    const second: CircularRecord = { name: 'second' };

    first.peer = second;
    second.peer = first;

    const target: CircularRecord = { existing: true };
    const mutualMerged = merge(target, first) as CircularRecord;

    expect(mutualMerged).toBe(target);
    expect(mutualMerged.existing).toBe(true);
    expect(mutualMerged.name).toBe('first');
    expect(mutualMerged.peer?.name).toBe('second');
    expect(mutualMerged.peer?.peer).toBe(mutualMerged);
  });
});
