import { isArray, isObjectLike, isPlainObject, isUndefined } from './guards';

type EqualCustomizer = (
  left: unknown,
  right: unknown,
  key?: PropertyKey,
  leftParent?: unknown,
  rightParent?: unknown,
) => boolean | undefined;

interface SeenPairs {
  leftToRight: WeakMap<object, object>;
  rightToLeft: WeakMap<object, object>;
}

interface CompareValuesParams {
  left: unknown;

  right: unknown;

  customizer?: EqualCustomizer;

  seen?: SeenPairs;
}

const getByteView = (value: ArrayBufferView): Uint8Array => {
  return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
};

const compareMaps = (
  left: Map<unknown, unknown>,
  right: Map<unknown, unknown>,
  customizer: EqualCustomizer | undefined,
  seen: SeenPairs,
): boolean => {
  if (left.size !== right.size) {
    return false;
  }

  const rightEntries = [...right.entries()];
  const matched = Array.from({ length: rightEntries.length }, () => false);

  for (const [leftKey, leftValue] of left.entries()) {
    let found = false;

    for (let index = 0; index < rightEntries.length; index += 1) {
      if (matched[index]) {
        continue;
      }

      const [rightKey, rightValue] = rightEntries[index]!;

      if (
        compareValues({ left: leftKey, right: rightKey, customizer, seen }) &&
        compareValues({ left: leftValue, right: rightValue, customizer, seen })
      ) {
        matched[index] = true;
        found = true;

        break;
      }
    }

    if (!found) {
      return false;
    }
  }

  return true;
};

const compareSets = (
  left: Set<unknown>,
  right: Set<unknown>,
  customizer: EqualCustomizer | undefined,
  seen: SeenPairs,
): boolean => {
  if (left.size !== right.size) {
    return false;
  }

  const rightValues = [...right.values()];
  const matched = Array.from({ length: rightValues.length }, () => false);

  for (const leftItem of left.values()) {
    let found = false;

    for (let index = 0; index < rightValues.length; index += 1) {
      if (matched[index]) {
        continue;
      }

      if (compareValues({ left: leftItem, right: rightValues[index], customizer, seen })) {
        matched[index] = true;
        found = true;

        break;
      }
    }

    if (!found) {
      return false;
    }
  }

  return true;
};

const compareValues = ({ left, right, customizer, seen }: CompareValuesParams): boolean => {
  if (customizer) {
    const customResult = customizer(left, right);

    if (!isUndefined(customResult)) {
      return customResult;
    }
  }

  if (eq(left, right)) {
    return true;
  }

  if (!isObjectLike(left) || !isObjectLike(right)) {
    return false;
  }

  const leftIsArray = isArray(left);

  if (leftIsArray !== isArray(right)) {
    return false;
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
    if (!ArrayBuffer.isView(left) || !ArrayBuffer.isView(right)) {
      return false;
    }

    if (left.constructor !== right.constructor || left.byteLength !== right.byteLength) {
      return false;
    }

    const leftBytes = getByteView(left);
    const rightBytes = getByteView(right);

    for (let index = 0; index < leftBytes.length; index += 1) {
      if (leftBytes[index] !== rightBytes[index]) {
        return false;
      }
    }

    return true;
  }

  const nextSeen =
    seen ??
    ({
      leftToRight: new WeakMap<object, object>(),
      rightToLeft: new WeakMap<object, object>(),
    } satisfies SeenPairs);
  const seenRight = nextSeen.leftToRight.get(left);

  if (seenRight) {
    return seenRight === right;
  }

  const seenLeft = nextSeen.rightToLeft.get(right);

  if (seenLeft) {
    return seenLeft === left;
  }

  // Keep only active comparisons so each candidate starts with the same ancestors.
  nextSeen.leftToRight.set(left, right);
  nextSeen.rightToLeft.set(right, left);
  try {
    return compareObjects(left, right, customizer, nextSeen);
  } finally {
    nextSeen.leftToRight.delete(left);
    nextSeen.rightToLeft.delete(right);
  }
};

const compareObjects = (
  left: object,
  right: object,
  customizer: EqualCustomizer | undefined,
  seen: SeenPairs,
): boolean => {
  if (left instanceof Map || right instanceof Map) {
    return left instanceof Map && right instanceof Map
      ? compareMaps(left, right, customizer, seen)
      : false;
  }

  if (left instanceof Set || right instanceof Set) {
    return left instanceof Set && right instanceof Set
      ? compareSets(left, right, customizer, seen)
      : false;
  }

  if (isArray(left) && isArray(right)) {
    if (left.length !== right.length) {
      return false;
    }

    for (let index = 0; index < left.length; index += 1) {
      const leftItem = left[index];
      const rightItem = right[index];

      if (customizer) {
        const customResult = customizer(leftItem, rightItem, index, left, right);

        if (!isUndefined(customResult)) {
          if (!customResult) {
            return false;
          }

          continue;
        }
      }

      if (!compareValues({ left: leftItem, right: rightItem, customizer, seen })) {
        return false;
      }
    }

    return true;
  }

  if (
    Object.getPrototypeOf(left) !== Object.getPrototypeOf(right) &&
    !(isPlainObject(left) && isPlainObject(right))
  ) {
    return false;
  }

  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftRecord);
  const rightKeys = Object.keys(rightRecord);

  if (leftKeys.length !== rightKeys.length) {
    return false;
  }

  for (const key of leftKeys) {
    if (!Object.hasOwn(rightRecord, key)) {
      return false;
    }

    const leftProp = leftRecord[key];
    const rightProp = rightRecord[key];

    if (customizer) {
      const customResult = customizer(leftProp, rightProp, key, leftRecord, rightRecord);

      if (!isUndefined(customResult)) {
        if (!customResult) {
          return false;
        }

        continue;
      }
    }

    if (!compareValues({ left: leftProp, right: rightProp, customizer, seen })) {
      return false;
    }
  }

  return true;
};

export const eq = (left: unknown, right: unknown): boolean => {
  return left === right || (Number.isNaN(left) && Number.isNaN(right));
};

// oxlint-disable-next-line typescript/no-explicit-any
export const isEqual = (left: any, right: any): boolean => {
  return compareValues({ left, right });
};

// oxlint-disable-next-line typescript/no-explicit-any
export const isEqualWith = (left: any, right: any, customizer?: EqualCustomizer): boolean => {
  return compareValues({ left, right, customizer });
};
