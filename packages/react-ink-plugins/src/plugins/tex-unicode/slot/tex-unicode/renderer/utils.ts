import { has } from '@fluxdown/utils';

import { SUBSCRIPTS, SUPERSCRIPTS, TEX_SYMBOLS, TEXT_WRAPPER_COMMANDS } from './consts';

interface ReadGroupResult {
  content: string;

  nextIndex: number;
}

const readGroup = (source: string, startIndex: number): ReadGroupResult => {
  let index = startIndex;

  while (index < source.length && source[index] === ' ') {
    index += 1;
  }

  if (index >= source.length) {
    return { content: '', nextIndex: index };
  }

  if (source[index] !== '{') {
    if (source[index] === '\\') {
      const match = /^\\[a-zA-Z]+/.exec(source.slice(index));

      if (match) {
        return { content: match[0], nextIndex: index + match[0].length };
      }
    }

    return { content: source[index], nextIndex: index + 1 };
  }

  let depth = 1;

  let cursor = index + 1;

  while (cursor < source.length && depth > 0) {
    const ch = source[cursor];

    if (ch === '\\') {
      cursor += 2;

      continue;
    }

    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
    }

    cursor += 1;
  }

  const end = depth === 0 ? cursor - 1 : cursor;

  return { content: source.slice(index + 1, end), nextIndex: cursor };
};

const toScript = (text: string, table: Record<string, string>, marker: '^' | '_'): string => {
  if (!text) {
    return '';
  }

  const mapped: string[] = [];

  for (const ch of text) {
    if (ch === ' ') {
      continue;
    }

    if (!has(table, [ch])) {
      return text.length === 1 ? `${marker}${text}` : `${marker}(${text})`;
    }

    mapped.push(table[ch]);
  }

  return mapped.join('');
};

const needsParens = (value: string): boolean => {
  return value.length > 1 && /[+\-*/\s]/.test(value);
};

export const formatTexToUnicode = (source: string): string => {
  let result = '';

  let index = 0;

  while (index < source.length) {
    const ch = source[index];

    if (ch === '\\') {
      const next = source[index + 1];

      if (!next) {
        break;
      }

      if (next === ',' || next === ';' || next === ':' || next === ' ') {
        result += ' ';

        index += 2;

        continue;
      }

      if (next === '!') {
        index += 2;

        continue;
      }

      if (next === '\\') {
        result += '\n';

        index += 2;

        continue;
      }

      if (next === '{' || next === '}' || next === '%' || next === '_' || next === '$') {
        result += next;

        index += 2;

        continue;
      }

      const commandMatch = /^[a-zA-Z]+/.exec(source.slice(index + 1));

      if (!commandMatch) {
        result += next;

        index += 2;

        continue;
      }

      const command = commandMatch[0];

      index += 1 + command.length;

      if (command === 'left' || command === 'right' || command === 'displaystyle') {
        continue;
      }

      if (command === 'frac' || command === 'dfrac' || command === 'tfrac') {
        const numerator = readGroup(source, index);

        const denominator = readGroup(source, numerator.nextIndex);

        const top = formatTexToUnicode(numerator.content);

        const bottom = formatTexToUnicode(denominator.content);

        result += `${needsParens(top) ? `(${top})` : top}/${needsParens(bottom) ? `(${bottom})` : bottom}`;

        index = denominator.nextIndex;

        continue;
      }

      if (command === 'sqrt') {
        let rootPrefix = '√';

        if (source[index] === '[') {
          const closeIndex = source.indexOf(']', index + 1);

          if (closeIndex !== -1) {
            const degree = formatTexToUnicode(source.slice(index + 1, closeIndex));

            rootPrefix = `${toScript(degree, SUPERSCRIPTS, '^')}√`;

            index = closeIndex + 1;
          }
        }

        const radicand = readGroup(source, index);

        const inner = formatTexToUnicode(radicand.content);

        result += inner.length > 1 ? `${rootPrefix}(${inner})` : `${rootPrefix}${inner}`;

        index = radicand.nextIndex;

        continue;
      }

      if (TEXT_WRAPPER_COMMANDS.includes(command)) {
        const group = readGroup(source, index);

        result += group.content;

        index = group.nextIndex;

        continue;
      }

      if (has(TEX_SYMBOLS, [command])) {
        result += TEX_SYMBOLS[command];

        continue;
      }

      result += command;

      continue;
    }

    if (ch === '^' || ch === '_') {
      const group = readGroup(source, index + 1);

      const formatted = formatTexToUnicode(group.content);

      result += toScript(formatted, ch === '^' ? SUPERSCRIPTS : SUBSCRIPTS, ch);

      index = group.nextIndex;

      continue;
    }

    if (ch === '{' || ch === '}') {
      index += 1;

      continue;
    }

    result += ch;

    index += 1;
  }

  return result.replace(/[ \t]{2,}/g, ' ').trim();
};
