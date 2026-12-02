import { has } from '@fluxdown/utils';
import { characterEntities } from 'character-entities';

const CHARACTER_ESCAPE_OR_REFERENCE =
  /\\([!-/:-@[-`{-~])|&(#(?:\d{1,7}|x[\da-f]{1,6})|[\da-z]{1,31});/gi;

const LINE_BREAK_PATTERN = /[ \t]*(\r\n|\r|\n)(?:[ \t]*(?:\r\n|\r|\n))*[ \t]*/g;

/**
 * Decode a numeric character reference safely per CommonMark / HTML5 rules.
 */
export const decodeNumericCharacterReference = (value: string, base: number): string => {
  const code = Number.parseInt(value, base);

  if (
    code < 9 ||
    code === 11 ||
    (code > 13 && code < 32) ||
    (code > 126 && code < 160) ||
    (code > 55_295 && code < 57_344) ||
    (code > 64_975 && code < 65_008) ||
    (code & 65_535) === 65_535 ||
    (code & 65_535) === 65_534 ||
    code > 1_114_111
  ) {
    return '\uFFFD';
  }

  return String.fromCodePoint(code);
};

/**
 * Decode a named HTML5 character reference without touching DOM APIs.
 */
export const decodeNamedCharacterReference = (name: string): string | false => {
  return has(characterEntities, name) ? characterEntities[name]! : false;
};

const decodeEscapeOrReference = (match: string, escaped?: string, reference?: string): string => {
  if (escaped) {
    return escaped;
  }

  if (!reference) {
    return match;
  }

  if (reference.charCodeAt(0) === 35) {
    const second = reference.charCodeAt(1);

    const hex = second === 120 || second === 88;

    return decodeNumericCharacterReference(reference.slice(hex ? 2 : 1), hex ? 16 : 10);
  }

  return decodeNamedCharacterReference(reference) || match;
};

/**
 * Decode CommonMark backslash escapes and HTML character references in a string.
 * Equivalent to `micromark-util-decode-string` without browser-only DOM exports.
 */
export const decodeMarkdownString = (value: string): string => {
  if (!value.includes('\\') && !value.includes('&')) {
    return value;
  }

  return value.replace(CHARACTER_ESCAPE_OR_REFERENCE, decodeEscapeOrReference);
};

const countTrailingBackslashes = (value: string, end: number): number => {
  let count = 0;

  while (end - count > 0 && value.charCodeAt(end - count - 1) === 92) {
    count += 1;
  }

  return count;
};

const normalizeMarkdownLineBreaks = (value: string): string => {
  if (!value.includes('\n') && !value.includes('\r')) {
    return value;
  }

  let output = '';

  let lastIndex = 0;

  for (const match of value.matchAll(LINE_BREAK_PATTERN)) {
    const matchStart = match.index;

    const matchText = match[0];

    const firstEol = match[1]!;

    const eolPos = matchText.indexOf(firstEol);

    const trailingHorizontal = matchText.slice(0, eolPos);

    const afterFirstEol = matchText.slice(eolPos + firstEol.length);

    const isBlankLine = /[\r\n]/.test(afterFirstEol);

    if (isBlankLine) {
      output += value.slice(lastIndex, matchStart);

      lastIndex = matchStart + matchText.length;

      continue;
    }

    // Two or more trailing spaces immediately before EOL form a hard break.
    let trailingSpaces = 0;

    for (let index = trailingHorizontal.length - 1; index >= 0; index -= 1) {
      if (trailingHorizontal.charCodeAt(index) === 32) {
        trailingSpaces += 1;
      } else {
        break;
      }
    }

    if (trailingSpaces >= 2) {
      output += value.slice(lastIndex, matchStart);

      lastIndex = matchStart + matchText.length;

      continue;
    }

    // An unescaped backslash directly before EOL forms a hard break.
    if (trailingHorizontal.length === 0 && countTrailingBackslashes(value, matchStart) % 2 === 1) {
      output += value.slice(lastIndex, matchStart - 1);

      lastIndex = matchStart + matchText.length;

      continue;
    }

    // Soft break: strip trailing spaces/tabs before EOL and leading spaces/tabs after EOL.
    output += value.slice(lastIndex, matchStart) + firstEol;

    lastIndex = matchStart + matchText.length;
  }

  if (lastIndex < value.length) {
    output += value.slice(lastIndex);
  }

  return output;
};

/**
 * Decode a CommonMark text span (NUL replacement, paragraph line breaks,
 * backslash escapes, and HTML character references) without instantiating `fromMarkdown`.
 */
export const decodeMarkdownText = (value: string): string => {
  if (
    !value.includes('\\') &&
    !value.includes('&') &&
    !value.includes('\n') &&
    !value.includes('\r') &&
    !value.includes('\0')
  ) {
    return value;
  }

  const safe = value.includes('\0') ? value.replaceAll('\0', '\uFFFD') : value;

  return decodeMarkdownString(normalizeMarkdownLineBreaks(safe));
};
