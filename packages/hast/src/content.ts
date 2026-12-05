// oxlint-disable-next-line unicorn/prefer-set-has -- Fixed lookup tables use arrays by convention.
const HIDDEN_TAG_NAMES = ['script', 'style', 'template'];

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const WHITESPACE = /\s/;
const OPEN_PUNCTUATION = /[\p{Ps}\p{Pi}]$/u;
const CLOSE_PUNCTUATION = /^[\p{Pe}\p{Pf},.!?:;。、，．！？：；]/u;

const SEGMENTER =
  typeof Intl === 'undefined' || typeof Intl.Segmenter !== 'function'
    ? null
    : new Intl.Segmenter(undefined, {
        granularity: 'grapheme',
      });

export const getTextUnits = function* (value: string): Generator<string> {
  if (!SEGMENTER) {
    yield* value;
    return;
  }

  for (const { segment } of SEGMENTER.segment(value)) {
    yield segment;
  }
};

const breaksWord = (previous: string, next: string, hasCjk: boolean, nextHasCjk: boolean) =>
  WHITESPACE.test(previous) ||
  WHITESPACE.test(next) ||
  ((hasCjk || nextHasCjk) && !CLOSE_PUNCTUATION.test(next) && !OPEN_PUNCTUATION.test(previous));

const wordRanges = function* (value: string) {
  let previous = '';
  let hasCjk = false;
  let cursor = 0;

  for (const unit of getTextUnits(value)) {
    const unitHasCjk = CJK.test(unit);

    if (previous && breaksWord(previous, unit, hasCjk, unitHasCjk)) {
      yield { end: cursor, hasCjk };
      hasCjk = false;
    }

    hasCjk ||= unitHasCjk;
    previous = unit;
    cursor += unit.length;
  }

  if (cursor > 0) {
    yield { end: cursor, hasCjk };
  }
};

export const getTextWords = function* (
  value: string,
  { mergeCjk = false }: { mergeCjk?: boolean } = {},
): Generator<string> {
  let start = 0;
  let end = 0;
  let previousCjk = false;

  for (const word of wordRanges(value)) {
    if (end > start && !(mergeCjk && previousCjk && word.hasCjk)) {
      yield value.slice(start, end);
      start = end;
    }

    end = word.end;
    previousCjk = word.hasCjk;
  }

  if (end > start) {
    yield value.slice(start, end);
  }
};

export const getTextWordStart = (units: readonly string[], index: number) => {
  if (Number.isNaN(index) || index <= 0 || units.length === 0) {
    return 0;
  }

  if (index >= units.length) {
    return units.length;
  }

  index = Math.floor(index);

  if (WHITESPACE.test(units[index]!)) {
    return index;
  }

  let start = index;

  while (start > 0 && !WHITESPACE.test(units[start - 1]!)) {
    start -= 1;
  }

  let previous = units[start]!;
  let hasCjk = CJK.test(previous);

  for (let cursor = start + 1; cursor <= index; cursor += 1) {
    const unit = units[cursor]!;
    const unitHasCjk = CJK.test(unit);

    if (breaksWord(previous, unit, hasCjk, unitHasCjk)) {
      start = cursor;
      hasCjk = false;
    }

    previous = unit;
    hasCjk ||= unitHasCjk;
  }

  return start;
};

export const isHiddenTagName = (tagName: string) => {
  return HIDDEN_TAG_NAMES.includes(tagName.toLowerCase());
};
