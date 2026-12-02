import { isArray, isNil, isString, isUndefined } from './guards';

type ReplaceCallback = (match: string, ...args: string[]) => string;

export const toString = (value: unknown): string => {
  if (isNil(value)) {
    return '';
  }

  if (isString(value)) {
    return value;
  }

  if (isArray(value)) {
    return value.map((item) => (isNil(item) ? '' : toString(item))).join(',');
  }

  if (Object.is(value, -0)) {
    return '-0';
  }

  return String(value);
};

export const toLower = (value?: string): string => {
  return toString(value).toLowerCase();
};

export const replace = (
  value: string,
  pattern: RegExp | string,
  replacement: string | ReplaceCallback,
): string => {
  const source = toString(value);

  return isString(replacement)
    ? source.replace(pattern, replacement)
    : source.replace(pattern, replacement);
};

export const trimStart = (value?: string, chars?: string): string => {
  const source = toString(value);

  if (isUndefined(chars)) {
    return source.trimStart();
  }

  let start = 0;

  while (start < source.length && chars.includes(source[start]!)) {
    start += 1;
  }

  return source.slice(start);
};

export const trimEnd = (value?: string, chars?: string): string => {
  const source = toString(value);

  if (isUndefined(chars)) {
    return source.trimEnd();
  }

  let end = source.length;

  while (end > 0 && chars.includes(source[end - 1]!)) {
    end -= 1;
  }

  return source.slice(0, end);
};

export const trim = (value?: string, chars?: string): string => {
  const source = toString(value);

  if (isUndefined(chars)) {
    return source.trim();
  }

  return trimEnd(trimStart(source, chars), chars);
};
