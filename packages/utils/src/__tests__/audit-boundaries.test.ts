import { cloneDeep, eq, isEqual, isEqualWith } from '../index';

test.each([
  [Number.NaN, Number.NaN, true],
  [-0, 0, true],
  [0n, 0, false],
  [undefined, null, false],
])('boundary / primitive equality / %s and %s', (left, right, expected) => {
  expect(eq(left, right)).toBe(expected);
  expect(isEqual(left, right)).toBe(expected);
});

test('boundary / own properties and key order', () => {
  expect(isEqual({ a: 1, 'b.c': [2] }, { 'b.c': [2], a: 1 })).toBe(true);
  expect(isEqual({ a: undefined }, { b: undefined })).toBe(false);
  expect(isEqual({ a: 1 }, Object.create({ a: 1 }))).toBe(false);
});

test('boundary / cyclic candidates in unordered collections', () => {
  const left: { value: number; self?: unknown } = { value: 1 };
  const right: { value: number; self?: unknown } = { value: 2 };
  left.self = left;
  right.self = right;

  expect(isEqual(new Set([left, right]), new Set([cloneDeep(right), cloneDeep(left)]))).toBe(true);
  const leftMap = new Map<unknown, unknown>([
    [left, left],
    [right, right],
  ]);
  const rightMap = new Map<unknown, unknown>([
    [cloneDeep(left), cloneDeep(right)],
    [cloneDeep(right), cloneDeep(left)],
  ]);
  expect(isEqual(leftMap, rightMap)).toBe(false);
});

test('boundary / failed map candidates do not become equal later', () => {
  const left = { value: 1 };
  const right = { value: 2 };

  expect(
    isEqual(new Map<unknown, unknown>([[left, left]]), new Map<unknown, unknown>([[right, right]])),
  ).toBe(false);
  expect(
    isEqual(
      new Map<unknown, unknown>([
        [left, 'match'],
        [{ value: 2 }, left],
      ]),
      new Map<unknown, unknown>([
        [right, 'match'],
        [{ value: 2 }, right],
      ]),
    ),
  ).toBe(false);
});

test('boundary / failed set subcomparisons cannot poison a later candidate', () => {
  const sharedLeft = { value: 1 };
  const sharedRight = { value: 2 };

  const left = new Set([
    { item: sharedLeft, key: 0 },
    { item: sharedRight, key: 1 },
  ]);
  const right = new Set([
    { item: sharedRight, key: 1 },
    { item: sharedRight, key: 0 },
  ]);

  expect(isEqual(left, right)).toBe(false);
});

test('boundary / equality is structural across shared references', () => {
  const shared = { value: 1 };
  expect(isEqual([shared, shared], [{ value: 1 }, { value: 1 }])).toBe(true);
  expect(isEqual([{ value: 1 }, { value: 1 }], [shared, shared])).toBe(true);
});

test('boundary / buffer contents and types', () => {
  expect(isEqual(new Uint8Array([1, 2]).buffer, new Uint8Array([1, 3]).buffer)).toBe(false);
  expect(isEqual(new ArrayBuffer(1), new ArrayBuffer(2))).toBe(false);
  expect(
    isEqual(
      new DataView(new Uint8Array([0, 1, 2]).buffer, 1, 2),
      new DataView(new Uint8Array([1, 2]).buffer),
    ),
  ).toBe(true);
});

test('boundary / clone shares cloned special references and view buffers', () => {
  const date = new Date(NaN);
  const regexp = /x/gi;
  regexp.lastIndex = 3;
  const buffer = new Uint8Array([1, 2, 3, 4]).buffer;
  const view = new DataView(buffer, 1, 2);
  const source = {
    date,
    linkedDate: date,
    regexp,
    linkedRegExp: regexp,
    buffer,
    view,
    linkedView: view,
  };
  const copy = cloneDeep(source);

  expect(copy.date).not.toBe(date);
  expect(copy.date).toBe(copy.linkedDate);
  expect(copy.regexp).toBe(copy.linkedRegExp);
  expect(copy.regexp.lastIndex).toBe(3);
  expect(copy.view).toBe(copy.linkedView);
  expect(copy.view.buffer).toBe(copy.buffer);
  expect(copy.view.byteOffset).toBe(1);
  expect(copy.view.getUint8(0)).toBe(2);
});

test('boundary / clone preserves own data keys and sparse slots', () => {
  const source: Record<string, unknown> = JSON.parse('{"__proto__":{"label":"data"}}');
  const sparse: unknown[] = [];
  sparse[1] = source;
  const copy = cloneDeep(sparse);

  expect(Object.hasOwn(copy, 0)).toBe(false);
  expect(Object.hasOwn(copy[1] as object, '__proto__')).toBe(true);
  expect(Object.getPrototypeOf(copy[1])).toBe(Object.prototype);
});

test('boundary / supports deep structural comparison', () => {
  let left: unknown = 1;
  let right: unknown = 1;

  for (let depth = 0; depth < 12_000; depth += 1) {
    left = { child: left };
    right = { child: right };
  }

  expect(isEqual(left, right)).toBe(true);
});

test('boundary / supports deep cloning', () => {
  let left: unknown = 1;

  for (let depth = 0; depth < 12_000; depth += 1) {
    left = { child: left };
  }

  let copy = cloneDeep(left) as { child: unknown };

  for (let depth = 0; depth < 12_000; depth += 1) {
    copy = copy.child as typeof copy;
  }

  expect(copy).toBe(1);
});

test('boundary / customizer receives array and property context', () => {
  const left = { values: [1] };
  const right = { values: [2] };
  const custom = jest.fn((_left, _right, key?: PropertyKey) => (key === 0 ? true : undefined));

  expect(isEqualWith(left, right, custom)).toBe(true);
  expect(custom).toHaveBeenNthCalledWith(1, left, right);
  expect(custom).toHaveBeenNthCalledWith(2, left.values, right.values, 'values', left, right);
  expect(custom).toHaveBeenNthCalledWith(4, 1, 2, 0, left.values, right.values);
});

test('boundary / comparison uses enumerable own properties', () => {
  const left = { name: 'same' };
  const right = Object.defineProperty({ alternate: 1 }, 'name', { value: 'same' });

  expect(isEqual(left, right)).toBe(false);
});

test('boundary / error data, cycles and type are preserved', () => {
  const source = new TypeError('sample', { cause: { details: [1] } });
  (source.cause as { details: unknown[] }).details.push(source);
  const copy = cloneDeep(source);

  expect(copy).toBeInstanceOf(TypeError);
  expect(copy.message).toBe('sample');
  expect(copy.cause).not.toBe(source.cause);
  expect((copy.cause as { details: unknown[] }).details[1]).toBe(copy);
  expect(isEqual(copy, source)).toBe(true);
  expect(isEqual(new Error('first'), new Error('second'))).toBe(false);
  expect(isEqual(new Error('same', { cause: 1 }), new Error('same', { cause: 2 }))).toBe(false);
});

test.each([1, true, 'text', 1n, Symbol('sample')])('boundary / boxed primitive %s', (value) => {
  const source = Object(value) as { valueOf(): unknown };
  const copy = cloneDeep(source);

  expect(copy).not.toBe(source);
  expect(copy.valueOf()).toBe(value);
  expect(isEqual(copy, source)).toBe(true);
  expect(isEqual(Object(1), Object(2))).toBe(false);
});

test('boundary / enumerable symbols and distinct symbol keys', () => {
  const key = Symbol('label');
  const left = { [key]: { value: 1 } };
  const copy = cloneDeep(left);

  expect(copy[key]).not.toBe(left[key]);
  expect(isEqual(left, copy)).toBe(true);
  expect(isEqual(left, { [key]: { value: 2 } })).toBe(false);
  expect(isEqual(left, { [Symbol('label')]: { value: 1 } })).toBe(false);
});

test.each(['object', 'array', 'map', 'set'] as const)(
  'cross / depth / iterates 8,200 nested %s containers',
  (kind) => {
    const structure = (leaf: unknown) => {
      let value = leaf;

      for (let depth = 0; depth < 8_200; depth += 1) {
        switch (kind) {
          case 'array':
            value = [value];
            break;
          case 'map':
            value = new Map([['next', value]]);
            break;
          case 'set':
            value = new Set([value]);
            break;
          case 'object':
            value = { next: value };
            break;
        }
      }

      return value;
    };

    const source = structure(1);
    const copy = cloneDeep(source);

    expect(copy).not.toBe(source);
    expect(isEqual(source, copy)).toBe(true);
    expect(isEqual(source, structure(2))).toBe(false);
  },
);

test('cross / cycles / distinguishes topology and isolates Map candidates', () => {
  const single: unknown[] = [];
  const first: unknown[] = [];
  const second: unknown[] = [];
  single.push(single);
  first.push(second);
  second.push(first);

  expect(isEqual(single, first)).toBe(false);
  expect(isEqual(first, single)).toBe(false);
  expect(isEqual(first, cloneDeep(first))).toBe(true);
  expect(
    isEqual(
      new Map([
        [{ name: 'key' }, 1],
        [{ name: 'key' }, 2],
      ]),
      new Map([
        [{ name: 'key' }, 2],
        [{ name: 'key' }, 1],
      ]),
    ),
  ).toBe(true);
});

test('cross / customizer / falls back from the keyed call to the binary call as on origin/main', () => {
  const signature: number[] = [];
  const customizer = (...args: [unknown, unknown, PropertyKey?, unknown?, unknown?]) => {
    signature.push(args.length);
    return args.length === 2 && typeof args[0] === 'number' ? true : undefined;
  };

  expect(isEqualWith({ value: 1 }, { value: 2 }, customizer)).toBe(true);
  expect(signature).toEqual([2, 5, 2]);
});
