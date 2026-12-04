// oxlint-disable-next-line typescript/no-explicit-any
type AnyFunction = (...args: any[]) => any;

export const identity = <T>(value: T): T => value;

export const noop = (): void => {};

export const stubFalse = (): false => false;

export const once = <T extends AnyFunction>(func: T): T => {
  let called = false;
  let result: ReturnType<T>;
  let target: T | undefined = func;

  return ((...args: Parameters<T>): ReturnType<T> => {
    if (!called) {
      called = true;

      if (target) {
        result = target(...args) as ReturnType<T>;
        target = undefined;
      }
    }

    return result;
  }) as T;
};
