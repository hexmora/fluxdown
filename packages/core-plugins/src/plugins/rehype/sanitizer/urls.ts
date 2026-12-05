import type { Schema } from 'hast-util-sanitize';

const WEB = ['http', 'https'];
const URL_PROPERTIES = new Set([
  'action',
  'archive',
  'background',
  'cite',
  'classid',
  'codebase',
  'data',
  'dynsrc',
  'formaction',
  'href',
  'icon',
  'imagesrcset',
  'itemid',
  'itemtype',
  'longdesc',
  'lowsrc',
  'manifest',
  'ping',
  'poster',
  'profile',
  'src',
  'srcset',
  'usemap',
  'xlinkhref',
]);
const URL_LIST_PROPERTIES = new Set(['archive', 'itemtype', 'ping']);
const RASTER_HEADER =
  /^data:image\/(?:avif|bmp|gif|jpeg|png|vnd\.microsoft\.icon|webp|x-icon);base64,/i;
const BASE64 = /^[a-z\d+/]+={0,2}$/i;
const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

// HAST contains attribute values after HTML character reference decoding.
// oxlint-disable-next-line no-control-regex -- The URL parser trims C0 controls and ASCII space.
const URL_PADDING = /^[\u0000-\u0020]+|[\u0000-\u0020]+$/g;
const URL_ASCII_NEWLINES = /[\t\n\r]/g;
export const FORBIDDEN_PROTOCOLS = new Set([
  'javascript',
  'vbscript',
  'livescript',
  'mocha',
  'file',
  'blob',
]);
// oxlint-disable-next-line no-control-regex -- Wider inspection is used only for denied scheme names.
const SCHEME_CONTROLS = /[\u0000-\u0020\u007f]/g;
const SCHEME_ENTITIES = /&#(?:x([a-f\d]+)|(\d+));?|&(colon|tab|newline);/gi;
const SCHEME = /^[a-z][a-z\d+.-]*$/i;
const SRCSET_WHITESPACE = /[\t\n\f\r ]/;

export const canonicalProperty = (key: string) => key.toLowerCase().replaceAll(/[:-]/g, '');

const isRasterData = (url: string) => {
  const header = RASTER_HEADER.exec(url);

  if (!header) {
    return false;
  }

  const payload = url.slice(header[0].length);

  if (payload.length % 4 !== 0 || !BASE64.test(payload)) {
    return false;
  }

  if (payload.endsWith('==')) {
    return BASE64_ALPHABET.indexOf(payload[payload.length - 3]!) % 16 === 0;
  }

  return !payload.endsWith('=') || BASE64_ALPHABET.indexOf(payload[payload.length - 2]!) % 4 === 0;
};

export const normalizeProtocols = (values: unknown): string[] | undefined => {
  if (!Array.isArray(values)) {
    return undefined;
  }

  return [
    ...new Set(
      values.flatMap((value: unknown) => {
        if (typeof value !== 'string') {
          return [];
        }

        const scheme = value.trim().toLowerCase().replace(/:$/, '');

        return SCHEME.test(scheme) && !FORBIDDEN_PROTOCOLS.has(scheme) ? [scheme] : [];
      }),
    ),
  ];
};

const getScheme = (value: string) => {
  const firstDelimiter = value.search(/[:/?#]/);

  return firstDelimiter !== -1 && value[firstDelimiter] === ':'
    ? value.slice(0, firstDelimiter).toLowerCase()
    : undefined;
};

const hasEncodedBlockedScheme = (url: string) => {
  // Inspect the leading token only. Encoded punctuation in a literal relative
  // HAST URL must not turn it into an unknown absolute scheme.
  const delimiter = url.search(/[/?]/);
  const prefix = delimiter < 0 ? url : url.slice(0, delimiter);
  const decoded = prefix.replace(
    SCHEME_ENTITIES,
    (original, hex?: string, decimal?: string, name?: string) => {
      if (name) {
        return name.toLowerCase() === 'colon' ? ':' : '';
      }

      const code = hex === undefined ? Number(decimal) : Number.parseInt(hex, 16);

      return code <= 127 ? String.fromCharCode(code) : original;
    },
  );
  const scheme = getScheme(decoded.replace(SCHEME_CONTROLS, ''));

  return scheme !== undefined && (FORBIDDEN_PROTOCOLS.has(scheme) || scheme === 'data');
};

const isSafeUrl = (
  value: string,
  protocols: readonly string[],
  allowRaster: boolean,
  absoluteWeb = false,
) => {
  const url = value.replace(URL_PADDING, '').replace(URL_ASCII_NEWLINES, '');
  const scheme = getScheme(url);

  if (absoluteWeb) {
    if (scheme === undefined || !WEB.includes(scheme) || !protocols.includes(scheme)) {
      return false;
    }

    try {
      return new URL(url).hostname.length > 0;
    } catch {
      return false;
    }
  }

  if (scheme === undefined) {
    return !url.includes('&') || !hasEncodedBlockedScheme(url);
  }

  if (scheme === 'data') {
    return allowRaster && protocols.includes(scheme) && isRasterData(url);
  }

  return !FORBIDDEN_PROTOCOLS.has(scheme) && SCHEME.test(scheme) && protocols.includes(scheme);
};

/** Read candidate URLs without treating the comma in a data URL as a separator. */
const checkSrcSet = (value: string, isSafe: (url: string) => boolean) => {
  let cursor = 0;
  let found = false;

  while (cursor < value.length) {
    const char = value[cursor]!;

    if (SRCSET_WHITESPACE.test(char) || char === ',') {
      cursor += 1;
      continue;
    }

    const start = cursor;

    while (cursor < value.length && !SRCSET_WHITESPACE.test(value[cursor]!)) {
      cursor += 1;
    }

    const token = value.slice(start, cursor);
    const url = token.replace(/,+$/, '');

    if (!isSafe(url)) {
      return false;
    }

    found = true;

    if (url.length !== token.length) {
      continue;
    }

    // Candidate descriptors can contain parentheses. Commas inside them are not separators.
    let inParentheses = false;

    while (cursor < value.length) {
      const descriptor = value[cursor++];

      if (descriptor === '(') {
        inParentheses = true;
      } else if (descriptor === ')') {
        inParentheses = false;
      } else if (descriptor === ',' && !inParentheses) {
        break;
      }
    }
  }

  return found;
};

export const createUrlFilter = (protocols: Schema['protocols']) => {
  const configured = new Map<string, string[]>();

  for (const [key, values] of Object.entries(protocols ?? {})) {
    const normalized = normalizeProtocols(values);

    if (normalized) {
      configured.set(canonicalProperty(key), normalized);
    }
  }

  return (tagName: string, property: string, value: unknown) => {
    if (!URL_PROPERTIES.has(property) && !configured.has(property)) {
      return true;
    }

    const srcSet = property === 'srcset' || property === 'imagesrcset';
    const allowed = configured.get(property) ?? (srcSet ? configured.get('src') : undefined) ?? WEB;
    const allowRaster =
      (property === 'src' && tagName === 'img') ||
      (property === 'srcset' && (tagName === 'img' || tagName === 'source'));
    const iframeSource = tagName === 'iframe' && property === 'src';
    const check = (url: string) => isSafeUrl(url, allowed, allowRaster, iframeSource);

    if (typeof value !== 'string') {
      if (!Array.isArray(value) || srcSet || !URL_LIST_PROPERTIES.has(property)) {
        return false;
      }

      return value.every((item: unknown) => typeof item === 'string' && check(item));
    }

    if (srcSet) {
      return checkSrcSet(value, check);
    }

    if (URL_LIST_PROPERTIES.has(property)) {
      return value
        .trim()
        .split(/[\t\n\f\r ]+/)
        .every(check);
    }

    return check(value);
  };
};
