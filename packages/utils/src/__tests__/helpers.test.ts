import {
  assign,
  castArray,
  ceil,
  clamp,
  cloneDeep,
  concat,
  defaults,
  differenceBy,
  eq,
  every,
  findLast,
  first,
  floor,
  forEach,
  forOwn,
  get,
  has,
  identity,
  isArray,
  isBoolean,
  isEmpty,
  isEqual,
  isEqualWith,
  isError,
  isFunction,
  isNaN,
  isNil,
  isNumber,
  isObject,
  isObjectLike,
  isPlainObject,
  isSafeInteger,
  isString,
  isUndefined,
  keys,
  last,
  mapValues,
  max,
  merge,
  min,
  noop,
  nth,
  omit,
  once,
  pick,
  replace,
  reverse,
  round,
  set,
  sortBy,
  sortedIndex,
  stubFalse,
  sumBy,
  tail,
  toLower,
  toNumber,
  toPairs,
  toString,
  trim,
  trimEnd,
  trimStart,
  uniq,
  values,
} from '../index';

const createCyclicValue = (label: string): Record<string, unknown> => {
  const value: Record<string, unknown> = { self: undefined, label };

  value.self = value;

  return value;
};

describe('guards', () => {
  it('checks primitive and object guards accurately', () => {
    expect(isArray([1])).toBe(true);
    expect(isArray('a')).toBe(false);
    expect(isBoolean(false)).toBe(true);
    expect(isBoolean(0)).toBe(false);
    expect(isUndefined(undefined)).toBe(true);
    expect(isUndefined(null)).toBe(false);
    expect(isNil(null)).toBe(true);
    expect(isNil(undefined)).toBe(true);
    expect(isNil(0)).toBe(false);
    expect(isNumber(1)).toBe(true);
    expect(isNumber('1')).toBe(false);
    expect(isNaN(Number.NaN)).toBe(true);
    expect(isNaN(undefined)).toBe(false);
    expect(isSafeInteger(42)).toBe(true);
    expect(isSafeInteger(1.5)).toBe(false);
    expect(isString('x')).toBe(true);
    expect(isFunction(() => {})).toBe(true);
    expect(isObject({})).toBe(true);
    expect(isObject(() => {})).toBe(true);
    expect(isObject(null)).toBe(false);
    expect(isObjectLike({})).toBe(true);
    expect(isObjectLike(() => {})).toBe(false);
    expect(isPlainObject({ a: 1 })).toBe(true);
    expect(isPlainObject(Object.create(null))).toBe(true);
    expect(isPlainObject(new Date())).toBe(false);
    expect(isPlainObject([])).toBe(false);
    expect(isError(new Error('boom'))).toBe(true);
    expect(isError({ name: 'Error', message: 'boom' })).toBe(false);
    expect(isEmpty(null)).toBe(true);
    expect(isEmpty([])).toBe(true);
    expect(isEmpty('')).toBe(true);
    expect(isEmpty({})).toBe(true);
    expect(isEmpty(new Map())).toBe(true);
    expect(isEmpty(new Set())).toBe(true);
    expect(isEmpty([1])).toBe(false);
    expect(isEmpty({ a: 1 })).toBe(false);
  });
});

describe('compare and clone', () => {
  it('supports eq, isEqual, isEqualWith, and circular structures', () => {
    expect(eq(Number.NaN, Number.NaN)).toBe(true);
    expect(eq(-0, 0)).toBe(true);
    expect(isEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true);
    expect(isEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(isEqual(new Date(100), new Date(100))).toBe(true);
    expect(isEqual(/abc/gi, /abc/gi)).toBe(true);
    expect(isEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2]))).toBe(true);

    const mapA = new Map<unknown, unknown>([['k', 1]]);
    const mapB = new Map<unknown, unknown>([['k', 1]]);

    mapA.set('self', mapA);
    mapB.set('self', mapB);

    expect(isEqual(mapA, mapB)).toBe(true);

    const setA = new Set<unknown>([{ x: 1 }]);
    const setB = new Set<unknown>([{ x: 1 }]);

    setA.add(setA);
    setB.add(setB);

    expect(isEqual(setA, setB)).toBe(true);

    expect(
      isEqualWith({ a: 1 }, { a: 2 }, (left, right) =>
        isNumber(left) && isNumber(right) ? true : undefined,
      ),
    ).toBe(true);
  });

  it('compares cyclic objects symmetrically', () => {
    type CyclicRecord = Record<string, unknown> & {
      self?: CyclicRecord;
    };

    const left: CyclicRecord = { label: 'same' };
    const right: CyclicRecord = { label: 'same' };

    left.self = left;
    right.self = right;

    expect(isEqual(left, right)).toBe(true);
    expect(isEqual(right, left)).toBe(true);

    const asymmetricLeft: CyclicRecord = { label: 'same' };
    const asymmetricRight: CyclicRecord = { label: 'same' };
    const detachedRight: CyclicRecord = { label: 'same' };

    asymmetricLeft.self = asymmetricLeft;
    asymmetricRight.self = detachedRight;
    detachedRight.self = detachedRight;

    expect(isEqual(asymmetricLeft, asymmetricRight)).toBe(false);
    expect(isEqual(asymmetricRight, asymmetricLeft)).toBe(false);
    expect(isEqualWith(asymmetricLeft, asymmetricRight, () => undefined)).toBe(false);
    expect(isEqualWith(asymmetricRight, asymmetricLeft, () => undefined)).toBe(false);

    const twoCycleA: CyclicRecord = { label: 'same' };
    const twoCycleB: CyclicRecord = { label: 'same' };

    twoCycleA.self = twoCycleB;
    twoCycleB.self = twoCycleA;

    expect(isEqual(left, twoCycleA)).toBe(false);
    expect(isEqual(twoCycleA, left)).toBe(false);
    expect(isEqualWith(left, twoCycleA, () => undefined)).toBe(false);
    expect(isEqualWith(twoCycleA, left, () => undefined)).toBe(false);
  });

  it('backtracks Map and Set cyclic candidates without poisoning later probes', () => {
    const mapA = new Map<unknown, unknown>([
      [{ id: 1 }, createCyclicValue('match')],
      [{ id: 1 }, createCyclicValue('fallback')],
    ]);
    const mapB = new Map<unknown, unknown>([
      [{ id: 1 }, createCyclicValue('fallback')],
      [{ id: 1 }, createCyclicValue('match')],
    ]);
    const mapDifferent = new Map<unknown, unknown>([
      [{ id: 1 }, createCyclicValue('fallback')],
      [{ id: 1 }, createCyclicValue('different')],
    ]);

    expect(isEqual(mapA, mapB)).toBe(true);
    expect(isEqual(mapB, mapA)).toBe(true);
    expect(isEqual(mapA, mapDifferent)).toBe(false);
    expect(isEqual(mapDifferent, mapA)).toBe(false);

    const setA = new Set<unknown>([createCyclicValue('match'), createCyclicValue('fallback')]);
    const setB = new Set<unknown>([createCyclicValue('fallback'), createCyclicValue('match')]);
    const setDifferent = new Set<unknown>([createCyclicValue('fallback'), createCyclicValue('different')]);

    expect(isEqual(setA, setB)).toBe(true);
    expect(isEqual(setB, setA)).toBe(true);
    expect(isEqual(setA, setDifferent)).toBe(false);
    expect(isEqual(setDifferent, setA)).toBe(false);

    const leftFirst = createCyclicValue('first');
    const leftSecond = createCyclicValue('second');
    const rightFirst = createCyclicValue('second');
    const rightSecond = createCyclicValue('first');

    const poisonedMapA = new Map<unknown, unknown>([
      [{ id: 1 }, leftFirst],
      [{ id: 1 }, leftSecond],
      [{ id: 2 }, { ref: leftFirst }],
    ]);
    const poisonedMapB = new Map<unknown, unknown>([
      [{ id: 1 }, rightFirst],
      [{ id: 1 }, rightSecond],
      [{ id: 2 }, { ref: rightFirst }],
    ]);

    expect(isEqual(poisonedMapA, poisonedMapB)).toBe(false);
    expect(isEqual(poisonedMapB, poisonedMapA)).toBe(false);

    const poisonedSetA = new Set<unknown>([leftFirst, leftSecond, { ref: leftFirst }]);
    const poisonedSetB = new Set<unknown>([rightFirst, rightSecond, { ref: rightFirst }]);

    expect(isEqual(poisonedSetA, poisonedSetB)).toBe(false);
    expect(isEqual(poisonedSetB, poisonedSetA)).toBe(false);
  });

  it('supports isEqualWith customizers inside cycles', () => {
    type CyclicRecord = Record<string, unknown> & {
      self?: CyclicRecord;
    };

    const left: CyclicRecord = { name: 'entry', updatedAt: 1 };
    const right: CyclicRecord = { name: 'entry', updatedAt: 2 };

    left.self = left;
    right.self = right;

    expect(
      isEqualWith(left, right, (_left, _right, key) => (key === 'updatedAt' ? true : undefined)),
    ).toBe(true);
    expect(
      isEqualWith(right, left, (_left, _right, key) => (key === 'updatedAt' ? true : undefined)),
    ).toBe(true);
    expect(isEqualWith(left, right, (_left, _right, key) => (key === 'name' ? false : undefined))).toBe(
      false,
    );
    expect(isEqualWith(right, left, (_left, _right, key) => (key === 'name' ? false : undefined))).toBe(
      false,
    );

    const sameLeft: CyclicRecord = { name: 'entry' };
    const sameRight: CyclicRecord = { name: 'entry' };
    const detachedRight: CyclicRecord = { name: 'entry' };

    sameLeft.self = sameLeft;
    sameRight.self = detachedRight;
    detachedRight.self = detachedRight;

    expect(isEqualWith(sameLeft, sameRight, (_l, _r, key) => (key === 'self' ? true : undefined))).toBe(
      true,
    );
    expect(isEqualWith(sameRight, sameLeft, (_l, _r, key) => (key === 'self' ? true : undefined))).toBe(
      true,
    );

    const equalLeft: CyclicRecord = { name: 'entry' };
    const equalRight: CyclicRecord = { name: 'entry' };

    equalLeft.self = equalLeft;
    equalRight.self = equalRight;

    expect(
      isEqualWith(equalLeft, equalRight, (_l, _r, key) => (key === 'self' ? false : undefined)),
    ).toBe(false);
    expect(
      isEqualWith(equalRight, equalLeft, (_l, _r, key) => (key === 'self' ? false : undefined)),
    ).toBe(false);
  });

  it('deep clones nested and circular values', () => {
    const original: Record<string, unknown> = {
      list: [1, { nested: new Date(42) }],
      map: new Map([['a', [1, 2]]]),
      set: new Set([{ k: 'v' }]),
      regex: /test/g,
    };

    original.self = original;

    const cloned = cloneDeep(original);

    expect(cloned).not.toBe(original);
    expect(cloned.self).toBe(cloned);
    expect(cloned.list).not.toBe(original.list);
    expect(isEqual(cloned, original)).toBe(true);
  });
});

describe('object helpers', () => {
  it('handles has, get, set, pick, omit, assign, defaults, merge, forOwn, mapValues', () => {
    const base = { a: { b: 1 }, c: 2 };

    expect(has(base, 'a')).toBe(true);
    expect(has(base, ['a', 'b'])).toBe(true);
    expect(has(base, 'toString')).toBe(false);
    expect(get(base, ['a', 'b'])).toBe(1);
    expect(get(base, 'a.b')).toBe(1);
    expect(get(base, 'missing', 9)).toBe(9);

    const target: Record<string, unknown> = {};

    set(target, ['nested', 'value'], 42);
    expect(target).toEqual({ nested: { value: 42 } });

    expect(keys({ a: 1, b: 2 })).toEqual(['a', 'b']);
    expect(values({ a: 1, b: 2 })).toEqual([1, 2]);
    expect(toPairs({ a: 1 })).toEqual([['a', 1]]);
    expect(pick({ a: 1, b: 2, c: 3 }, ['a', 'c'])).toEqual({ a: 1, c: 3 });
    expect(omit({ a: 1, b: 2, c: 3 }, ['b'])).toEqual({ a: 1, c: 3 });
    expect(assign({ a: 1 }, { b: 2 })).toEqual({ a: 1, b: 2 });
    expect(defaults({ a: 1, b: undefined }, { a: 9, b: 2, c: 3 })).toEqual({
      a: 1,
      b: 2,
      c: 3,
    });
    expect(merge({}, { theme: { color: 'red', size: 12 } }, { theme: { color: 'blue' } })).toEqual({
      theme: { color: 'blue', size: 12 },
    });

    const visited: string[] = [];

    forOwn({ a: 1, b: 2, c: 3 }, (_, key) => {
      visited.push(key);

      return key !== 'b';
    });
    expect(visited).toEqual(['a', 'b']);
    expect(mapValues({ a: 1, b: 2 }, (value) => value * 2)).toEqual({ a: 2, b: 4 });
  });
});

describe('collection, number, string, and function helpers', () => {
  it('handles collection helpers', () => {
    expect(castArray(1)).toEqual([1]);
    expect(castArray([1, 2])).toEqual([1, 2]);
    expect(castArray()).toEqual([]);
    expect(concat([1], 2, [3, 4])).toEqual([1, 2, 3, 4]);
    expect(differenceBy([{ id: 1 }, { id: 2 }], [{ id: 2 }], (item) => item.id)).toEqual([
      { id: 1 },
    ]);

    const sparse: (number | undefined)[] = [];

    sparse[1] = 1;
    expect(every(sparse, (item) => !isUndefined(item))).toBe(false);
    expect(findLast([1, 2, 3, 2], (item) => item === 2)).toBe(2);
    expect(first([10, 20])).toBe(10);
    expect(last([10, 20])).toBe(20);
    expect(nth([10, 20, 30], -1)).toBe(30);
    expect(nth('abc', 1)).toBe('b');
    expect(reverse([1, 2, 3])).toEqual([3, 2, 1]);
    expect(sortBy(['c', 'a', 'b'])).toEqual(['a', 'b', 'c']);
    expect(
      sortBy(
        [
          { a: 1, b: 2 },
          { a: 1, b: 1 },
          { a: 0, b: 9 },
        ],
        (item) => item.a,
        (item) => item.b,
      ),
    ).toEqual([
      { a: 0, b: 9 },
      { a: 1, b: 1 },
      { a: 1, b: 2 },
    ]);
    expect(sortedIndex(['a', 'c', 'e'], 'd')).toBe(2);
    expect(sumBy([{ length: 2 }, { length: 3 }], 'length')).toBe(5);
    expect(sumBy([{ n: 2 }, { n: 4 }], (item) => item.n)).toBe(6);
    expect(tail([1, 2, 3])).toEqual([2, 3]);
    expect(uniq([1, 2, 1, 3])).toEqual([1, 2, 3]);

    const seen: number[] = [];

    forEach([1, 2, 3], (item) => {
      seen.push(item);

      return item < 2;
    });
    expect(seen).toEqual([1, 2]);
  });

  it('handles number, string, and function helpers', () => {
    expect(ceil(4.006, 2)).toBe(4.01);
    expect(floor(4.006, 2)).toBe(4);
    expect(round(4.006, 2)).toBe(4.01);
    expect(clamp(10, 0, 5)).toBe(5);
    expect(clamp(-3, 0, 5)).toBe(0);
    expect(max([1, 5, 3])).toBe(5);
    expect(min([1, 5, 3])).toBe(1);
    expect(toNumber(' 42 ')).toBe(42);
    expect(toNumber(Symbol('x'))).toBeNaN();

    expect(toString(null)).toBe('');
    expect(toString(-0)).toBe('-0');
    expect(toLower('ABC')).toBe('abc');
    expect(replace('fooBar', /[A-Z]/g, (letter) => `-${toLower(letter)}`)).toBe('foo-bar');
    expect(trimStart('\t  hi', '\t ')).toBe('hi');
    expect(trimEnd('hi  ')).toBe('hi');
    expect(trim('  hi  ')).toBe('hi');

    expect(identity(42)).toBe(42);
    expect(noop()).toBeUndefined();
    expect(stubFalse()).toBe(false);

    let count = 0;
    const incrementOnce = once(() => {
      count += 1;

      return count;
    });

    expect(incrementOnce()).toBe(1);
    expect(incrementOnce()).toBe(1);
    expect(count).toBe(1);
  });
});
