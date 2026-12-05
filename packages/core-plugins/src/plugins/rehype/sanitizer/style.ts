const STYLE_PROPERTIES = new Set(
  (
    'background background-color border border-bottom border-color border-left border-radius ' +
    'border-right border-style border-top border-width box-sizing color direction display font ' +
    'font-family font-size font-style font-variant font-weight height letter-spacing line-height ' +
    'margin margin-bottom margin-left margin-right margin-top max-height max-width min-height ' +
    'min-width opacity outline outline-color outline-style outline-width overflow-wrap padding ' +
    'padding-bottom padding-left padding-right padding-top text-align text-decoration ' +
    'text-decoration-color text-decoration-line text-decoration-style text-indent text-shadow ' +
    'text-transform unicode-bidi vertical-align visibility white-space width word-break ' +
    'word-spacing word-wrap'
  ).split(' '),
);

const STYLE_FUNCTIONS = new Set(
  (
    'rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix calc min max clamp ' +
    'linear-gradient radial-gradient conic-gradient repeating-linear-gradient ' +
    'repeating-radial-gradient repeating-conic-gradient'
  ).split(' '),
);
const IDENTIFIER_CHARACTER = /[a-z0-9_-]/i;

const readFunctionName = (value: string) => {
  let end = value.length;

  while (end > 0 && /\s/.test(value[end - 1]!)) {
    end -= 1;
  }

  let start = end;

  while (start > 0 && IDENTIFIER_CHARACTER.test(value[start - 1]!)) {
    start -= 1;
  }

  return value.slice(start, end).toLowerCase();
};

/** Checks each declaration independently while preserving quoted CSS strings. */
export const sanitizeStyle = (style: string): string | null => {
  const retained: string[] = [];
  let declaration = '';
  let quote = '';
  let depth = 0;
  let valid = true;

  const finish = () => {
    const colon = declaration.indexOf(':');

    if (valid && depth === 0 && !quote && colon > 0) {
      const property = declaration.slice(0, colon).trim().toLowerCase();
      const value = declaration.slice(colon + 1).trim();

      if (value && STYLE_PROPERTIES.has(property)) {
        retained.push(`${property}: ${value}`);
      }
    }

    declaration = '';
    valid = true;
  };

  for (let index = 0; index < style.length; index += 1) {
    const char = style[index]!;
    const code = char.charCodeAt(0);

    if ((code < 32 && !'\t\n\r\f'.includes(char)) || code === 127) {
      valid = false;
    }

    if (quote) {
      if (char === '\\' && index + 1 < style.length) {
        declaration += char + style[++index];
        continue;
      }

      if (char === quote) {
        quote = '';
      }
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '/' && style[index + 1] === '*') {
      const end = style.indexOf('*/', index + 2);

      if (end < 0) {
        return retained.length ? retained.join('; ') : null;
      }

      index = end + 1;
      continue;
    } else if (char === ';' && depth === 0) {
      finish();
      continue;
    } else if (char === '(') {
      if (valid) {
        const name = readFunctionName(declaration);
        valid = name ? STYLE_FUNCTIONS.has(name) : depth > 0;
      }
      depth += 1;
    } else if (char === ')') {
      valid &&= depth > 0;
      depth = Math.max(0, depth - 1);
    } else if (char === '\\') {
      valid = false;
      index += 1;
      continue;
    } else if (char === '@' || char === '{' || char === '}') {
      valid = false;
    }

    declaration += char;
  }

  finish();
  return retained.length ? retained.join('; ') : null;
};
