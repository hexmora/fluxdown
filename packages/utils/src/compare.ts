import { isObjectLike, isPlainObject } from './guards';

type EqualCustomizer = (
  left: unknown,
  right: unknown,
  key?: PropertyKey,
  leftParent?: unknown,
  rightParent?: unknown,
) => boolean | undefined;

type Pair = { left: unknown; right: unknown };
type Entry = [unknown, unknown];
type Collection = Map<unknown, unknown> | Set<unknown>;

type PropertyFrame = {
  kind: 'properties';
  left: Record<PropertyKey, unknown>;
  right: Record<PropertyKey, unknown>;
  keys: PropertyKey[] | null;
  rightKeys: PropertyKey[] | null;
  error: boolean;
  length: number;
  index: number;
};

type CollectionFrame = {
  kind: 'collection';
  left: Collection;
  right: Collection;
  entries: Iterator<Entry>;
  map: boolean;
  stage: 'next' | 'lookup' | 'key' | 'value';
  current?: Entry;
  candidates?: Entry[];
  matched?: Uint8Array;
  index: number;
};

type Frame = PropertyFrame | CollectionFrame;
type ActivePairs = { left: Map<object, object>; right: Map<object, object> };
const MAP_DEPTH = 16;

const isEnumerable = Object.prototype.propertyIsEnumerable;

const enumerableKeys = (value: object) => {
  const keys: PropertyKey[] = Object.keys(value);

  for (const key of Object.getOwnPropertySymbols(value)) {
    if (isEnumerable.call(value, key)) {
      keys.push(key);
    }
  }

  return keys;
};

const isBuffer = (value: object): value is ArrayBufferLike =>
  value instanceof ArrayBuffer ||
  (typeof SharedArrayBuffer !== 'undefined' && value instanceof SharedArrayBuffer);

const bytesOf = (value: ArrayBufferLike | ArrayBufferView) =>
  ArrayBuffer.isView(value)
    ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
    : new Uint8Array(value);

const compareBytes = (
  left: ArrayBufferLike | ArrayBufferView,
  right: ArrayBufferLike | ArrayBufferView,
) => {
  if (left.constructor !== right.constructor || left.byteLength !== right.byteLength) {
    return false;
  }

  const leftBytes = bytesOf(left);
  const rightBytes = bytesOf(right);

  for (let index = 0; index < leftBytes.length; index += 1) {
    if (leftBytes[index] !== rightBytes[index]) {
      return false;
    }
  }

  return true;
};

const createCollectionFrame = (left: Collection, right: Collection): CollectionFrame | boolean => {
  if (left.size !== right.size) {
    return false;
  }

  return (
    left.size === 0 || {
      kind: 'collection',
      left,
      right,
      entries: left.entries(),
      map: left instanceof Map,
      stage: 'next',
      index: 0,
    }
  );
};

const compareSpecial = (
  left: object,
  right: object,
  leftPrototype: unknown,
): CollectionFrame | boolean | undefined => {
  if (left instanceof Map || right instanceof Map) {
    return left instanceof Map && right instanceof Map && createCollectionFrame(left, right);
  }

  if (left instanceof Set || right instanceof Set) {
    return left instanceof Set && right instanceof Set && createCollectionFrame(left, right);
  }

  if (left instanceof Date || right instanceof Date) {
    return left instanceof Date && right instanceof Date && eq(left.getTime(), right.getTime());
  }

  if (left instanceof RegExp || right instanceof RegExp) {
    return (
      left instanceof RegExp &&
      right instanceof RegExp &&
      left.source === right.source &&
      left.flags === right.flags
    );
  }

  if (ArrayBuffer.isView(left) || ArrayBuffer.isView(right)) {
    return ArrayBuffer.isView(left) && ArrayBuffer.isView(right) && compareBytes(left, right);
  }

  if (isBuffer(left) || isBuffer(right)) {
    return isBuffer(left) && isBuffer(right) && compareBytes(left, right);
  }

  if (left instanceof WeakMap || left instanceof WeakSet || left instanceof Promise) {
    return false;
  }

  if (
    Number.prototype.isPrototypeOf(left) ||
    Boolean.prototype.isPrototypeOf(left) ||
    String.prototype.isPrototypeOf(left) ||
    leftPrototype === BigInt.prototype ||
    leftPrototype === Symbol.prototype
  ) {
    if (leftPrototype !== Object.getPrototypeOf(right) || !eq(left.valueOf(), right.valueOf())) {
      return false;
    }
  }
};

const createPropertyFrame = (
  left: object,
  right: object,
  keys: PropertyKey[] | null,
  rightKeys: PropertyKey[] | null,
  length: number,
  error = false,
): PropertyFrame | true => {
  return (
    length === 0 || {
      kind: 'properties',
      left: left as PropertyFrame['left'],
      right: right as PropertyFrame['right'],
      keys,
      rightKeys,
      error,
      length,
      index: 0,
    }
  );
};

const comparePair = (
  { left, right }: Pair,
  customizer: EqualCustomizer | undefined,
  stack: Frame[],
  active: ActivePairs | undefined,
): Frame | boolean => {
  const customResult = customizer?.(left, right);

  if (customResult !== undefined) {
    return customResult;
  }

  if (!isObjectLike(left) || !isObjectLike(right)) {
    return eq(left, right);
  }

  if (active) {
    const pairedRight = active.left.get(left);
    const pairedLeft = active.right.get(right);

    if (pairedRight !== undefined || pairedLeft !== undefined) {
      return pairedRight === right && pairedLeft === left;
    }
  } else {
    for (let index = stack.length - 1; index >= 0; index -= 1) {
      const ancestor = stack[index]!;

      if (ancestor.left === left || ancestor.right === right) {
        return ancestor.left === left && ancestor.right === right;
      }
    }
  }

  if (left === right) {
    return true;
  }

  if (Array.isArray(left)) {
    return (
      Array.isArray(right) &&
      left.length === right.length &&
      createPropertyFrame(left, right, null, null, left.length)
    );
  }

  if (Array.isArray(right)) {
    return false;
  }

  const leftPrototype: unknown = Object.getPrototypeOf(left);
  const rightPrototype: unknown = Object.getPrototypeOf(right);

  if (leftPrototype !== Object.prototype || rightPrototype !== Object.prototype) {
    if (leftPrototype !== null || rightPrototype !== null) {
      const special = compareSpecial(left, right, leftPrototype);

      if (special !== undefined) {
        return special;
      }
    }

    if (leftPrototype !== rightPrototype && !(isPlainObject(left) && isPlainObject(right))) {
      return false;
    }
  }

  const keys = enumerableKeys(left);
  const rightKeys = enumerableKeys(right);

  if (keys.length !== rightKeys.length) {
    return false;
  }

  const error = left instanceof Error && right instanceof Error;

  if (error) {
    if (left.name !== right.name || left.message !== right.message) {
      return false;
    }

    for (const key of ['cause', 'errors']) {
      if (!keys.includes(key) && (Object.hasOwn(left, key) || Object.hasOwn(right, key))) {
        if (!Object.hasOwn(left, key) || !Object.hasOwn(right, key)) {
          return false;
        }

        keys.push(key);
      }
    }
  }

  return createPropertyFrame(left, right, keys, rightKeys, keys.length, error);
};

const nextProperty = (
  frame: PropertyFrame,
  previous: boolean | undefined,
  customizer?: EqualCustomizer,
): Pair | boolean => {
  if (previous === false) {
    return false;
  }

  while (frame.index < frame.length) {
    const index = frame.index++;
    const key = frame.keys ? frame.keys[index]! : index;

    if (
      frame.rightKeys &&
      frame.rightKeys[index] !== key &&
      !isEnumerable.call(frame.right, key) &&
      !(frame.error && (key === 'cause' || key === 'errors') && Object.hasOwn(frame.right, key))
    ) {
      return false;
    }

    const left = frame.left[key];
    const right = frame.right[key];

    if (customizer) {
      const result = customizer(left, right, key, frame.left, frame.right);

      if (result !== undefined) {
        if (!result) {
          return false;
        }

        continue;
      }
    } else if (eq(left, right) && !isObjectLike(left)) {
      continue;
    }

    return { left, right };
  }

  return true;
};

const nextCollectionPair = (
  frame: CollectionFrame,
  previous: boolean | undefined,
  customizer?: EqualCustomizer,
): Pair | boolean => {
  if (frame.stage === 'lookup') {
    if (previous === false) {
      return false;
    }

    frame.stage = 'next';
  } else if (frame.stage !== 'next') {
    if (previous && frame.stage === 'key' && frame.map) {
      frame.stage = 'value';

      return { left: frame.current![1], right: frame.candidates![frame.index]![1] };
    }

    if (previous) {
      frame.matched![frame.index] = 1;
      frame.stage = 'next';
    } else {
      frame.index += 1;
    }
  }

  while (frame.stage === 'next') {
    const next = frame.entries.next();

    if (next.done) {
      return true;
    }

    const [key, value] = next.value;

    if (!customizer && !isObjectLike(key)) {
      if (!frame.right.has(key)) {
        return false;
      }

      if (frame.right instanceof Map) {
        const other = frame.right.get(key);

        if (!eq(value, other) || isObjectLike(value)) {
          frame.stage = 'lookup';
          return { left: value, right: other };
        }
      }

      continue;
    }

    frame.current = next.value;
    frame.index = 0;
    frame.stage = 'key';

    if (!frame.candidates) {
      const candidates = [...frame.right.entries()];

      frame.candidates = customizer
        ? candidates
        : candidates.filter(([candidate]) => isObjectLike(candidate));
      frame.matched = new Uint8Array(frame.candidates.length);
    }
  }

  const candidates = frame.candidates!;

  while (frame.index < candidates.length && frame.matched![frame.index]) {
    frame.index += 1;
  }

  if (frame.index === candidates.length) {
    return false;
  }

  frame.stage = 'key';

  return { left: frame.current![0], right: candidates[frame.index]![0] };
};

/**
 * Only active ancestors participate in cyclic pairing. Unordered candidates
 * leave the stack before a retry, so unsuccessful pairs cannot affect it.
 */
const compareValues = (left: unknown, right: unknown, customizer?: EqualCustomizer): boolean => {
  if (!customizer && (!isObjectLike(left) || !isObjectLike(right) || left === right)) {
    return eq(left, right);
  }

  const stack: Frame[] = [];
  let active: ActivePairs | undefined;
  let pair: Pair | undefined = { left, right };
  let result: boolean | undefined;

  while (true) {
    if (pair) {
      const comparison = comparePair(pair, customizer, stack, active);

      if (typeof comparison === 'boolean') {
        result = comparison;
      } else {
        stack.push(comparison);
        if (active) {
          active.left.set(comparison.left, comparison.right);
          active.right.set(comparison.right, comparison.left);
        } else if (stack.length === MAP_DEPTH) {
          active = { left: new Map(), right: new Map() };

          for (const frame of stack) {
            active.left.set(frame.left, frame.right);
            active.right.set(frame.right, frame.left);
          }
        }
        result = undefined;
      }

      pair = undefined;
    }

    const frame = stack[stack.length - 1];

    if (!frame) {
      return result!;
    }

    const next =
      frame.kind === 'properties'
        ? nextProperty(frame, result, customizer)
        : nextCollectionPair(frame, result, customizer);

    if (typeof next === 'boolean') {
      stack.pop();
      active?.left.delete(frame.left);
      active?.right.delete(frame.right);
      result = next;
    } else {
      pair = next;
    }
  }
};

export const eq = (left: unknown, right: unknown): boolean => {
  return left === right || (Number.isNaN(left) && Number.isNaN(right));
};

// oxlint-disable-next-line typescript/no-explicit-any
export const isEqual = (left: any, right: any): boolean => {
  return compareValues(left, right);
};

// oxlint-disable-next-line typescript/no-explicit-any
export const isEqualWith = (left: any, right: any, customizer?: EqualCustomizer): boolean => {
  return compareValues(left, right, customizer);
};
