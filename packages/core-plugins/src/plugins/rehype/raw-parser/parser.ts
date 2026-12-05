import type { Comment, Element, Nodes, Properties, Root, RootContent, Text } from 'hast';

import { has, isArray, isUndefined, last } from '@fluxdown/utils';
import { characterEntities } from 'character-entities';
import { find, html, normalize, type Schema, svg } from 'property-information';

export interface RawParserOptions {
  /**
   * List of custom HAST node types to pass through untouched.
   *
   * If a passed-through node exposes `children`, those children are parsed recursively.
   */
  passThrough?: string[];

  /**
   * Whether to neutralize disallowed raw HTML tags per the GFM tagfilter extension.
   */
  tagfilter?: boolean;
}

export interface BuildRawHastParams {
  tree: Root;

  options: RawParserOptions;

  passThroughSet?: ReadonlySet<string>;
}

type RawNode = {
  type: 'raw';
  value: string;
};

type HtmlNode = Nodes | RawNode;

type RawMode = 'data' | 'rawtext' | 'rcdata' | 'script' | 'plaintext';

type Namespace = 'html' | 'svg';

interface OpenFrame {
  node: Root | Element;
  tagName: string;
  space: Namespace;
  rawMode: RawMode;
}

interface RawAttribute {
  name: string;
  value: string;
}

const COMMENT_CLOSE = /--!?>/g;

const GFM_TAGFILTER_EXPRESSION =
  /<(\/?)(iframe|noembed|noframes|plaintext|script|style|textarea|title|xmp)(?=[\t\n\f\r />])/gi;

const STANDARD_HAST_TYPES = new Set(['root', 'element', 'text', 'comment', 'doctype']);

const VOID_ELEMENTS = new Set([
  'area',
  'base',
  'basefont',
  'bgsound',
  'br',
  'col',
  'command',
  'embed',
  'frame',
  'hr',
  'img',
  'input',
  'keygen',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const RAWTEXT_ELEMENTS = new Set(['iframe', 'noembed', 'noframes', 'style', 'xmp']);
const RCDATA_ELEMENTS = new Set(['textarea', 'title']);

const SVG_HTML_INTEGRATION_POINTS = new Set(['desc', 'foreignObject', 'title']);

const SVG_CASE_SENSITIVE_TAG_NAMES = new Map<string, string>(
  [
    'altGlyph',
    'altGlyphDef',
    'altGlyphItem',
    'animateColor',
    'animateMotion',
    'animateTransform',
    'clipPath',
    'feBlend',
    'feColorMatrix',
    'feComponentTransfer',
    'feComposite',
    'feConvolveMatrix',
    'feDiffuseLighting',
    'feDisplacementMap',
    'feDistantLight',
    'feDropShadow',
    'feFlood',
    'feFuncA',
    'feFuncB',
    'feFuncG',
    'feFuncR',
    'feGaussianBlur',
    'feImage',
    'feMerge',
    'feMergeNode',
    'feMorphology',
    'feOffset',
    'fePointLight',
    'feSpecularLighting',
    'feSpotLight',
    'feTile',
    'feTurbulence',
    'foreignObject',
    'glyphRef',
    'linearGradient',
    'radialGradient',
    'solidColor',
    'textArea',
    'textPath',
  ].map((tag) => [tag.toLowerCase(), tag]),
);

const P_CLOSING_TAGS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'details',
  'dialog',
  'dd',
  'div',
  'dl',
  'dt',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hgroup',
  'hr',
  'li',
  'main',
  'menu',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'table',
  'ul',
]);

const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const P_TARGET = new Set(['p']);
const LI_TARGET = new Set(['li']);
const DT_DD_TARGET = new Set(['dt', 'dd']);
const TD_TH_TARGET = new Set(['td', 'th']);
const TR_TARGETS = new Set(['td', 'th', 'tr']);
const TABLE_SECTION_TARGETS = new Set(['td', 'th', 'tr', 'thead', 'tbody', 'tfoot']);
const LIST_SCOPES = new Set(['ul', 'ol', 'menu', 'table', 'template']);
const DL_SCOPES = new Set(['dl', 'table', 'template']);
const P_SCOPES = new Set(['table', 'template', 'caption', 'td', 'th', 'marquee', 'object']);
const TABLE_CELL_SCOPES = new Set(['tr', 'table', 'thead', 'tbody', 'tfoot', 'template']);
const TABLE_ROW_SCOPES = new Set(['table', 'thead', 'tbody', 'tfoot', 'template']);
const TABLE_SECTION_SCOPES = new Set(['table', 'template']);

/**
 * Legacy HTML4 named character references that HTML5 allows without a trailing semicolon.
 */
const LEGACY_ENTITIES = new Set(
  'AElig AMP Aacute Acirc Agrave Aring Atilde Auml COPY Ccedil ETH Eacute Ecirc Egrave Euml GT Iacute Icirc Igrave Iuml LT Ntilde Oacute Ocirc Ograve Oslash Otilde Ouml QUOT REG THORN Uacute Ucirc Ugrave Uuml Yacute aacute acirc acute aelig agrave amp aring atilde auml brvbar ccedil cedil cent copy curren deg divide eacute ecirc egrave eth euml frac12 frac14 frac34 gt iacute icirc iexcl igrave iquest iuml laquo lt macr micro middot nbsp not ntilde oacute ocirc ograve ordf ordm oslash otilde ouml para plusmn pound quot raquo reg sect shy sup1 sup2 sup3 szlig thorn times uacute ucirc ugrave uml uuml yacute yen yuml'.split(
    ' ',
  ),
);

/**
 * HTML5 C1 control character numeric reference replacement table (0x80..0x9F).
 */
const HTML5_C1_REPLACEMENTS: Record<number, number> = {
  0x80: 0x20ac,
  0x82: 0x201a,
  0x83: 0x0192,
  0x84: 0x201e,
  0x85: 0x2026,
  0x86: 0x2020,
  0x87: 0x2021,
  0x88: 0x02c6,
  0x89: 0x2030,
  0x8a: 0x0160,
  0x8b: 0x2039,
  0x8c: 0x0152,
  0x8e: 0x017d,
  0x91: 0x2018,
  0x92: 0x2019,
  0x93: 0x201c,
  0x94: 0x201d,
  0x95: 0x2022,
  0x96: 0x2013,
  0x97: 0x2014,
  0x98: 0x02dc,
  0x99: 0x2122,
  0x9a: 0x0161,
  0x9b: 0x203a,
  0x9c: 0x0153,
  0x9e: 0x017e,
  0x9f: 0x0178,
};

const isAsciiAlpha = (code: number): boolean =>
  (code >= 65 && code <= 90) || (code >= 97 && code <= 122);

const isAsciiDigit = (code: number): boolean => code >= 48 && code <= 57;

const isAsciiAlnum = (code: number): boolean => isAsciiAlpha(code) || isAsciiDigit(code);

const isAsciiHex = (code: number): boolean =>
  isAsciiDigit(code) || (code >= 65 && code <= 70) || (code >= 97 && code <= 102);

const isHtmlWhitespace = (code: number): boolean =>
  code === 32 || code === 9 || code === 10 || code === 12 || code === 13;

const decodeNumericCodePoint = (code: number): string => {
  if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
    return '\uFFFD';
  }

  const mapped = HTML5_C1_REPLACEMENTS[code];

  return String.fromCodePoint(mapped ?? code);
};

const decodeHtmlEntities = (input: string, inAttribute: boolean): string => {
  const firstAmp = input.indexOf('&');

  if (firstAmp === -1) {
    return input;
  }

  const len = input.length;
  let output = firstAmp > 0 ? input.slice(0, firstAmp) : '';
  let index = firstAmp;

  while (index < len) {
    const nextAmp = input.indexOf('&', index);

    if (nextAmp === -1) {
      output += input.slice(index);
      break;
    }

    if (nextAmp > index) {
      output += input.slice(index, nextAmp);
      index = nextAmp;
    }

    if (index + 1 >= len) {
      output += '&';
      break;
    }

    const second = input.charCodeAt(index + 1);

    // Numeric reference: &#123; or &#x1A;
    if (second === 35 /* # */) {
      let cursor = index + 2;
      let isHex = false;

      if (cursor < len) {
        const third = input.charCodeAt(cursor);

        if (third === 120 /* x */ || third === 88 /* X */) {
          isHex = true;
          cursor += 1;
        }
      }

      const digitsStart = cursor;

      while (
        cursor < len &&
        (isHex ? isAsciiHex(input.charCodeAt(cursor)) : isAsciiDigit(input.charCodeAt(cursor)))
      ) {
        cursor += 1;
      }

      if (cursor > digitsStart) {
        const rawNumber = input.slice(digitsStart, cursor);
        const code = Number.parseInt(rawNumber, isHex ? 16 : 10);

        if (cursor < len && input.charCodeAt(cursor) === 59 /* ; */) {
          cursor += 1;
        }

        output += decodeNumericCodePoint(Number.isFinite(code) ? code : 0x110000);
        index = cursor;
        continue;
      }

      output += '&';
      index += 1;
      continue;
    }

    // Named reference: &name; or legacy &name
    if (isAsciiAlpha(second)) {
      let cursor = index + 2;
      const maxEnd = Math.min(len, index + 33);

      while (cursor < maxEnd && isAsciiAlnum(input.charCodeAt(cursor))) {
        cursor += 1;
      }

      const name = input.slice(index + 1, cursor);

      const hasSemicolon = cursor < len && input.charCodeAt(cursor) === 59 /* ; */;

      if (hasSemicolon && has(characterEntities, name)) {
        output += characterEntities[name]!;

        index = cursor + 1;

        continue;
      }

      // Legacy semicolon-less named references per HTML5 spec
      const followedByEquals = cursor < len && input.charCodeAt(cursor) === 61 /* = */;

      const followedByAlnum = cursor < len && isAsciiAlnum(input.charCodeAt(cursor));

      if (inAttribute) {
        if (!followedByAlnum && !followedByEquals && LEGACY_ENTITIES.has(name)) {
          output += characterEntities[name]!;

          index = cursor;

          continue;
        }
      } else {
        // In text mode, HTML5 matches the longest legacy prefix (e.g. `&copy` or `&notit;`)
        let matchedLength = 0;

        for (let k = Math.min(name.length, 6); k >= 2; k -= 1) {
          const prefix = name.slice(0, k);

          if (LEGACY_ENTITIES.has(prefix)) {
            matchedLength = k;

            break;
          }
        }

        if (matchedLength > 0) {
          const prefix = name.slice(0, matchedLength);

          output += characterEntities[prefix]!;

          index = index + 1 + matchedLength;

          continue;
        }
      }
    }

    output += '&';

    index += 1;
  }

  return output;
};

const trimHtmlWhitespace = (value: string): string => {
  return value.replace(/^[ \t\n\f\r]+|[ \t\n\f\r]+$/g, '');
};

const parseSpaceSeparated = (value: string): string[] => {
  const trimmed = trimHtmlWhitespace(value);

  return trimmed === '' ? [] : trimmed.split(/[ \t\n\f\r]+/);
};

const parseCommaSeparated = (value: string): string[] => {
  if (value === '') {
    return [];
  }

  const parts = value.split(',');

  const result: string[] = [];

  for (let i = 0; i < parts.length; i += 1) {
    const trimmed = trimHtmlWhitespace(parts[i]!);

    if (i === parts.length - 1 && trimmed === '') {
      break;
    }

    result.push(trimmed);
  }

  return result;
};

const parseTokenProperty = (info: ReturnType<typeof find>, value: string): string | number => {
  if (info.number && value !== '' && !Number.isNaN(Number(value))) {
    return Number(value);
  }

  return value;
};

const parsePrimitiveProperty = (
  info: ReturnType<typeof find>,
  value: string,
): string | number | boolean => {
  if (info.number && value !== '' && !Number.isNaN(Number(value))) {
    return Number(value);
  }

  if (
    (info.boolean || info.overloadedBoolean) &&
    (value === '' || normalize(value) === normalize(info.property))
  ) {
    return true;
  }

  return value;
};

const convertRawAttributes = (attrs: RawAttribute[], space: Namespace): Properties => {
  const properties: Properties = {};

  if (attrs.length === 0) {
    return properties;
  }

  const schema: Schema = space === 'svg' ? svg : html;

  const seen = new Set<string>();

  for (const attr of attrs) {
    const lowerName = attr.name.toLowerCase();

    if (seen.has(lowerName) || has(Object.prototype, lowerName)) {
      continue;
    }

    seen.add(lowerName);

    const info = find(schema, lowerName);

    if (info.spaceSeparated) {
      const tokens = parseSpaceSeparated(attr.value);

      properties[info.property] = tokens.map((token) => parseTokenProperty(info, token));
    } else if (info.commaSeparated) {
      const tokens = parseCommaSeparated(attr.value);

      properties[info.property] = tokens.map((token) => parseTokenProperty(info, token));
    } else if (info.commaOrSpaceSeparated) {
      const tokens = parseSpaceSeparated(parseCommaSeparated(attr.value).join(' '));

      properties[info.property] = tokens.map((token) => parseTokenProperty(info, token));
    } else {
      properties[info.property] = parsePrimitiveProperty(info, attr.value);
    }
  }

  return properties;
};

const cloneProperties = (properties: Properties | undefined): Properties => {
  if (!properties) {
    return {};
  }

  const copy: Properties = {};

  for (const key of Object.keys(properties)) {
    const val = properties[key];

    copy[key] = isArray(val) ? [...val] : val;
  }

  return copy;
};

const getRawModeForTag = (tagName: string, space: Namespace): RawMode => {
  if (space !== 'html') {
    return 'data';
  }

  if (tagName === 'script') {
    return 'script';
  }

  if (tagName === 'plaintext') {
    return 'plaintext';
  }

  if (RAWTEXT_ELEMENTS.has(tagName)) {
    return 'rawtext';
  }

  if (RCDATA_ELEMENTS.has(tagName)) {
    return 'rcdata';
  }

  return 'data';
};

export interface RawInspectionResult {
  hasRaw: boolean;

  needsNormalize: boolean;
}

// oxlint-disable-next-line unicorn/prefer-set-has -- Fixed lookup tables use arrays by convention.
const TABLE_STRUCTURAL_ELEMENTS = ['table', 'thead', 'tbody', 'tfoot', 'tr', 'colgroup'];

const isPlainTextNode = (node: HtmlNode): node is Text => {
  return node.type === 'text' && isUndefined(node.data);
};

const isTableStructuralWhitespace = (parentTagName: string, node: HtmlNode): boolean => {
  return (
    TABLE_STRUCTURAL_ELEMENTS.includes(parentTagName) &&
    isPlainTextNode(node) &&
    /^\s*$/.test(node.value)
  );
};

/**
 * Inspect whether a HAST tree contains any `raw` nodes or requires lightweight
 * HTML5 normalization (table structural whitespace / adjacent plain text merging)
 * while validating that all non-standard nodes are permitted.
 */
export const inspectRawNodes = (
  tree: HtmlNode,
  passThroughSet: ReadonlySet<string> | undefined,
): RawInspectionResult => {
  let hasRaw = false;

  let needsNormalize = false;

  const walk = (node: HtmlNode): void => {
    const type = node.type;

    if (type === 'raw') {
      hasRaw = true;

      return;
    }

    if (!STANDARD_HAST_TYPES.has(type) && !passThroughSet?.has(type)) {
      throw new Error(`Cannot compile \`${type}\` node`);
    }

    if ('children' in node && isArray(node.children)) {
      const parentTagName = type === 'element' ? node.tagName.toLowerCase() : '';

      let previousWasPlainText = false;

      for (const child of node.children) {
        if (parentTagName && isTableStructuralWhitespace(parentTagName, child)) {
          needsNormalize = true;

          continue;
        }

        const currentIsPlainText = isPlainTextNode(child);

        if (currentIsPlainText && previousWasPlainText) {
          needsNormalize = true;
        }

        previousWasPlainText = currentIsPlainText;

        walk(child);
      }
    }
  };

  walk(tree);

  return { hasRaw, needsNormalize };
};

const normalizeHastNode = <T extends Nodes>(node: T): T => {
  if (!('children' in node) || !isArray(node.children)) {
    return node;
  }

  const parentTagName = node.type === 'element' ? node.tagName.toLowerCase() : '';

  let changed = false;

  const nextChildren: RootContent[] = [];

  for (const child of node.children) {
    if (parentTagName && isTableStructuralWhitespace(parentTagName, child)) {
      changed = true;

      continue;
    }

    const mapped = normalizeHastNode(child) as RootContent;

    if (mapped !== child) {
      changed = true;
    }

    const previous = last(nextChildren);

    if (previous && isPlainTextNode(previous) && isPlainTextNode(mapped)) {
      nextChildren[nextChildren.length - 1] = {
        type: 'text',
        value: previous.value + mapped.value,
      };

      changed = true;

      continue;
    }

    nextChildren.push(mapped);
  }

  return changed ? ({ ...node, children: nextChildren } as T) : node;
};

/**
 * Apply lightweight HTML5 structural normalization without reparsing:
 * omit whitespace-only text inside table structural containers and coalesce
 * adjacent plain text siblings while preserving metadata-bearing text boundaries.
 */
export const normalizeHastTree = (tree: Root): Root => {
  return normalizeHastNode(tree);
};

class RawHtmlFragmentBuilder {
  readonly root: Root = { type: 'root', children: [] };

  private readonly stack: OpenFrame[];

  private readonly options: RawParserOptions;

  private readonly passThroughSet: ReadonlySet<string> | undefined;

  constructor(options: RawParserOptions, passThroughSet: ReadonlySet<string> | undefined) {
    this.options = options;

    this.passThroughSet = passThroughSet;

    this.stack = [
      {
        node: this.root,
        tagName: '#root',
        space: 'html',
        rawMode: 'data',
      },
    ];
  }

  private get current(): OpenFrame {
    return last(this.stack)!;
  }

  private getChildSpace(): Namespace {
    const frame = this.current;

    if (frame.space === 'svg' && SVG_HTML_INTEGRATION_POINTS.has(frame.tagName)) {
      return 'html';
    }

    return frame.space;
  }

  private appendNode(node: RootContent): void {
    const parent = this.current.node;

    if (parent.type === 'root') {
      parent.children.push(node);
    } else if (node.type !== 'doctype') {
      parent.children.push(node);
    }
  }

  private appendText(value: string, preserveBoundary?: Text): void {
    if (preserveBoundary) {
      this.appendNode(preserveBoundary);

      return;
    }

    if (value === '') {
      return;
    }

    if (
      this.current.space === 'html' &&
      TABLE_STRUCTURAL_ELEMENTS.includes(this.current.tagName) &&
      /^\s*$/.test(value)
    ) {
      return;
    }

    const safe = value.includes('\0') ? value.replaceAll('\0', '\uFFFD') : value;

    const children = this.current.node.children;

    const tail = last(children);

    if (tail && tail.type === 'text' && isUndefined(tail.data)) {
      tail.value += safe;
    } else {
      children.push({ type: 'text', value: safe });
    }
  }

  private findInScope(
    targetTags: ReadonlySet<string>,
    scopeBoundaries: ReadonlySet<string>,
  ): number {
    for (let i = this.stack.length - 1; i > 0; i -= 1) {
      const frame = this.stack[i]!;

      if (frame.space === 'html' && targetTags.has(frame.tagName)) {
        return i;
      }

      if (frame.space !== 'html' || scopeBoundaries.has(frame.tagName)) {
        return -1;
      }
    }

    return -1;
  }

  private popTo(index: number): void {
    while (this.stack.length > index) {
      const frame = this.stack.pop()!;

      if (frame.node.type === 'element' && frame.tagName === 'template' && frame.space === 'html') {
        frame.node.content = { type: 'root', children: frame.node.children };
        frame.node.children = [];
      }
    }
  }

  private applyImplicitClosing(tagName: string): void {
    if (P_CLOSING_TAGS.has(tagName)) {
      const pIndex = this.findInScope(P_TARGET, P_SCOPES);

      if (pIndex !== -1) {
        this.popTo(pIndex);
      }
    }

    if (tagName === 'li') {
      const liIndex = this.findInScope(LI_TARGET, LIST_SCOPES);

      if (liIndex !== -1) {
        this.popTo(liIndex);
      }
    } else if (tagName === 'dt' || tagName === 'dd') {
      const dtddIndex = this.findInScope(DT_DD_TARGET, DL_SCOPES);

      if (dtddIndex !== -1) {
        this.popTo(dtddIndex);
      }
    } else if (tagName === 'option') {
      if (this.current.space === 'html' && this.current.tagName === 'option') {
        this.popTo(this.stack.length - 1);
      }
    } else if (tagName === 'optgroup') {
      if (this.current.space === 'html' && this.current.tagName === 'option') {
        this.popTo(this.stack.length - 1);
      }

      if (this.current.space === 'html' && this.current.tagName === 'optgroup') {
        this.popTo(this.stack.length - 1);
      }
    } else if (tagName === 'td' || tagName === 'th') {
      const cellIndex = this.findInScope(TD_TH_TARGET, TABLE_CELL_SCOPES);

      if (cellIndex !== -1) {
        this.popTo(cellIndex);
      }
    } else if (tagName === 'tr') {
      const rowIndex = this.findInScope(TR_TARGETS, TABLE_ROW_SCOPES);

      if (rowIndex !== -1) {
        this.popTo(rowIndex);
      }
    } else if (tagName === 'thead' || tagName === 'tbody' || tagName === 'tfoot') {
      const sectionIndex = this.findInScope(TABLE_SECTION_TARGETS, TABLE_SECTION_SCOPES);

      if (sectionIndex !== -1) {
        this.popTo(sectionIndex);
      }
    } else if (HEADING_TAGS.has(tagName)) {
      if (this.current.space === 'html' && HEADING_TAGS.has(this.current.tagName)) {
        this.popTo(this.stack.length - 1);
      }
    }
  }

  private openRawElement(rawTagName: string, attrs: RawAttribute[], selfClosing: boolean): void {
    const lower = rawTagName.toLowerCase();
    const parentSpace = this.getChildSpace();
    const space: Namespace = parentSpace === 'svg' || lower === 'svg' ? 'svg' : 'html';

    if (space === 'html') {
      this.applyImplicitClosing(lower);
    }

    const tagName = space === 'svg' ? (SVG_CASE_SENSITIVE_TAG_NAMES.get(lower) ?? lower) : lower;
    const element: Element = {
      type: 'element',
      tagName,
      properties: convertRawAttributes(attrs, space),
      children: [],
    };

    this.appendNode(element);

    const isVoid = space === 'html' && VOID_ELEMENTS.has(tagName);
    const closesImmediately = isVoid || (space === 'svg' && selfClosing);

    if (!closesImmediately) {
      this.stack.push({
        node: element,
        tagName,
        space,
        rawMode: getRawModeForTag(tagName, space),
      });
    }
  }

  private closeRawElement(rawTagName: string): void {
    const lower = rawTagName.toLowerCase();

    // HTML5 special case: orphan `</br>` creates `<br>`.
    if (this.getChildSpace() === 'html' && lower === 'br') {
      this.openRawElement('br', [], false);
      return;
    }

    for (let i = this.stack.length - 1; i > 0; i -= 1) {
      const frame = this.stack[i]!;

      if (frame.tagName.toLowerCase() === lower) {
        this.popTo(i);
        return;
      }

      // Do not close across a `<template>` boundary from inside it.
      if (frame.space === 'html' && frame.tagName === 'template') {
        return;
      }
    }
  }

  private processRawTextMode(input: string, start: number): number {
    const frame = this.current;
    const mode = frame.rawMode;

    if (mode === 'plaintext') {
      this.appendText(input.slice(start));
      return input.length;
    }

    const target = frame.tagName;
    const targetLen = target.length;
    const len = input.length;
    let cursor = start;

    while (cursor < len) {
      const closePos = input.indexOf('</', cursor);

      if (closePos === -1) {
        const chunk = input.slice(start);

        this.appendText(mode === 'rcdata' ? decodeHtmlEntities(chunk, false) : chunk);
        return len;
      }

      const nameStart = closePos + 2;
      const nameEnd = nameStart + targetLen;

      if (
        nameEnd <= len &&
        input.slice(nameStart, nameEnd).toLowerCase() === target &&
        (nameEnd === len ||
          isHtmlWhitespace(input.charCodeAt(nameEnd)) ||
          input.charCodeAt(nameEnd) === 62 /* > */ ||
          input.charCodeAt(nameEnd) === 47) /* / */
      ) {
        const gtPos = input.indexOf('>', nameEnd);

        if (gtPos !== -1) {
          const chunk = input.slice(start, closePos);

          this.appendText(mode === 'rcdata' ? decodeHtmlEntities(chunk, false) : chunk);
          this.popTo(this.stack.length - 1);
          return gtPos + 1;
        }
      }

      cursor = closePos + 2;
    }

    const chunk = input.slice(start);

    this.appendText(mode === 'rcdata' ? decodeHtmlEntities(chunk, false) : chunk);
    return len;
  }

  private parseStartTag(input: string, ltPos: number): number {
    const len = input.length;
    let cursor = ltPos + 1;

    while (cursor < len) {
      const ch = input.charCodeAt(cursor);

      if (isHtmlWhitespace(ch) || ch === 47 /* / */ || ch === 62 /* > */) {
        break;
      }

      cursor += 1;
    }

    const rawTagName = input.slice(ltPos + 1, cursor);
    const attrs: RawAttribute[] = [];
    let selfClosing = false;

    while (cursor < len) {
      while (cursor < len && isHtmlWhitespace(input.charCodeAt(cursor))) {
        cursor += 1;
      }

      if (cursor >= len) {
        // Incomplete start tag at EOF is discarded per HTML5 spec.
        return len;
      }

      const ch = input.charCodeAt(cursor);

      if (ch === 62 /* > */) {
        this.openRawElement(rawTagName, attrs, selfClosing);
        return cursor + 1;
      }

      if (ch === 47 /* / */) {
        cursor += 1;

        if (cursor < len && input.charCodeAt(cursor) === 62 /* > */) {
          selfClosing = true;
          this.openRawElement(rawTagName, attrs, selfClosing);
          return cursor + 1;
        }

        continue;
      }

      // Attribute name
      const attrStart = cursor;

      while (cursor < len) {
        const code = input.charCodeAt(cursor);

        if (
          isHtmlWhitespace(code) ||
          code === 61 /* = */ ||
          code === 47 /* / */ ||
          code === 62 /* > */
        ) {
          break;
        }

        cursor += 1;
      }

      const attrName = input.slice(attrStart, cursor);

      while (cursor < len && isHtmlWhitespace(input.charCodeAt(cursor))) {
        cursor += 1;
      }

      let attrValue = '';

      if (cursor < len && input.charCodeAt(cursor) === 61 /* = */) {
        cursor += 1;

        while (cursor < len && isHtmlWhitespace(input.charCodeAt(cursor))) {
          cursor += 1;
        }

        if (cursor >= len) {
          // Incomplete attribute value at EOF: discard unclosed tag.
          return len;
        }

        const quote = input.charCodeAt(cursor);

        if (quote === 34 /* " */ || quote === 39 /* ' */) {
          cursor += 1;
          const valStart = cursor;
          const closeQuote = input.indexOf(quote === 34 ? '"' : "'", cursor);

          if (closeQuote === -1) {
            // Unclosed quoted attribute at EOF: discard incomplete start tag.
            return len;
          }

          attrValue = decodeHtmlEntities(input.slice(valStart, closeQuote), true);
          cursor = closeQuote + 1;
        } else {
          const valStart = cursor;

          while (cursor < len) {
            const code = input.charCodeAt(cursor);

            if (isHtmlWhitespace(code) || code === 62 /* > */) {
              break;
            }

            cursor += 1;
          }

          attrValue = decodeHtmlEntities(input.slice(valStart, cursor), true);
        }
      }

      if (attrName.length > 0) {
        attrs.push({ name: attrName, value: attrValue });
      }
    }

    // Reached EOF without closing `>`: discard incomplete start tag.
    return len;
  }

  private parseEndTag(input: string, ltPos: number): number {
    const len = input.length;
    const nameStart = ltPos + 2;

    if (nameStart >= len) {
      this.appendText('</');
      return len;
    }

    const first = input.charCodeAt(nameStart);

    if (first === 62 /* > */) {
      // `</>` is ignored in HTML5.
      return nameStart + 1;
    }

    if (!isAsciiAlpha(first)) {
      // Bogus comment `</...>`
      const gtPos = input.indexOf('>', nameStart);
      const end = gtPos === -1 ? len : gtPos;

      this.appendNode({ type: 'comment', value: input.slice(nameStart, end) });
      return gtPos === -1 ? len : gtPos + 1;
    }

    let cursor = nameStart + 1;

    while (cursor < len) {
      const ch = input.charCodeAt(cursor);

      if (isHtmlWhitespace(ch) || ch === 47 /* / */ || ch === 62 /* > */) {
        break;
      }

      cursor += 1;
    }

    const tagName = input.slice(nameStart, cursor);
    const gtPos = input.indexOf('>', cursor);

    if (gtPos === -1) {
      // Unclosed end tag at EOF: discard.
      return len;
    }

    this.closeRawElement(tagName);
    return gtPos + 1;
  }

  private parseMarkupDeclaration(input: string, ltPos: number): number {
    const len = input.length;
    const afterBang = ltPos + 2;

    // Comment: <!-- ... -->
    if (input.startsWith('--', afterBang)) {
      const contentStart = afterBang + 2;

      // HTML5 abrupt-closing comments: `<!-->` and `<!--->`
      if (contentStart < len && input.charCodeAt(contentStart) === 62 /* > */) {
        this.appendNode({ type: 'comment', value: '' });
        return contentStart + 1;
      }

      if (input.startsWith('->', contentStart)) {
        this.appendNode({ type: 'comment', value: '' });
        return contentStart + 2;
      }

      COMMENT_CLOSE.lastIndex = contentStart;
      const close = COMMENT_CLOSE.exec(input);

      if (!close) {
        this.appendNode({ type: 'comment', value: input.slice(contentStart) });
        return len;
      }

      this.appendNode({ type: 'comment', value: input.slice(contentStart, close.index) });
      return close.index + close[0].length;
    }

    // DOCTYPE: ignored in fragment mode (matching parse5 fragment parser)
    if (input.slice(afterBang, afterBang + 7).toLowerCase() === 'doctype') {
      const gtPos = input.indexOf('>', afterBang + 7);

      return gtPos === -1 ? len : gtPos + 1;
    }

    // CDATA: `<![CDATA[...]]>`
    if (input.startsWith('[CDATA[', afterBang)) {
      const contentStart = afterBang + 7;
      const closePos = input.indexOf(']]>', contentStart);

      if (this.getChildSpace() === 'svg') {
        const value =
          closePos === -1 ? input.slice(contentStart) : input.slice(contentStart, closePos);

        this.appendText(value);
        return closePos === -1 ? len : closePos + 3;
      }

      const gtPos = input.indexOf('>', afterBang);
      const end = gtPos === -1 ? len : gtPos;

      this.appendNode({ type: 'comment', value: input.slice(afterBang, end) });
      return gtPos === -1 ? len : gtPos + 1;
    }

    // Bogus comment `<!...>`
    const gtPos = input.indexOf('>', afterBang);
    const end = gtPos === -1 ? len : gtPos;

    this.appendNode({ type: 'comment', value: input.slice(afterBang, end) });
    return gtPos === -1 ? len : gtPos + 1;
  }

  private handleRaw(rawValue: string): void {
    const input = this.options.tagfilter
      ? rawValue.replace(GFM_TAGFILTER_EXPRESSION, '&lt;$1$2')
      : rawValue;
    const len = input.length;
    let cursor = 0;

    while (cursor < len) {
      if (this.current.rawMode !== 'data') {
        cursor = this.processRawTextMode(input, cursor);
        continue;
      }

      const ltPos = input.indexOf('<', cursor);

      if (ltPos === -1) {
        this.appendText(decodeHtmlEntities(input.slice(cursor), false));
        break;
      }

      if (ltPos > cursor) {
        this.appendText(decodeHtmlEntities(input.slice(cursor, ltPos), false));
      }

      if (ltPos + 1 >= len) {
        this.appendText('<');
        break;
      }

      const next = input.charCodeAt(ltPos + 1);

      if (isAsciiAlpha(next)) {
        cursor = this.parseStartTag(input, ltPos);
      } else if (next === 47 /* / */) {
        cursor = this.parseEndTag(input, ltPos);
      } else if (next === 33 /* ! */) {
        cursor = this.parseMarkupDeclaration(input, ltPos);
      } else if (next === 63 /* ? */) {
        // Processing instruction treated as bogus comment per HTML5 spec
        const gtPos = input.indexOf('>', ltPos + 1);
        const end = gtPos === -1 ? len : gtPos;

        this.appendNode({ type: 'comment', value: input.slice(ltPos + 1, end) });
        cursor = gtPos === -1 ? len : gtPos + 1;
      } else {
        this.appendText('<');
        cursor = ltPos + 1;
      }
    }
  }

  handleNode(node: HtmlNode): void {
    switch (node.type) {
      case 'root': {
        for (const child of node.children) {
          this.handleNode(child);
        }

        break;
      }

      case 'raw': {
        this.handleRaw(node.value);

        break;
      }

      case 'text': {
        if (!isUndefined(node.data)) {
          const copy: Text = {
            type: 'text',
            value: node.value,
            data: node.data,
            ...(!isUndefined(node.position) ? { position: node.position } : {}),
          };

          this.appendText(node.value, copy);
        } else {
          this.appendText(node.value);
        }

        break;
      }

      case 'comment': {
        const comment: Comment = {
          type: 'comment',
          value: node.value,
          ...(!isUndefined(node.position) ? { position: node.position } : {}),
        };

        this.appendNode(comment);

        break;
      }

      case 'doctype': {
        this.appendNode({ type: 'doctype' });

        break;
      }

      case 'element': {
        if (this.current.rawMode === 'plaintext') {
          break;
        }

        const lower = node.tagName.toLowerCase();

        const parentSpace = this.getChildSpace();

        const space: Namespace = parentSpace === 'svg' || lower === 'svg' ? 'svg' : 'html';

        if (space === 'html') {
          this.applyImplicitClosing(lower);
        }

        const tagName =
          space === 'svg' ? (SVG_CASE_SENSITIVE_TAG_NAMES.get(lower) ?? lower) : lower;

        const element: Element = {
          type: 'element',
          tagName,
          properties: cloneProperties(node.properties),
          children: [],
          ...(!isUndefined(node.data) ? { data: node.data } : {}),
          ...(!isUndefined(node.position) ? { position: node.position } : {}),
        };

        this.appendNode(element);

        if (space === 'html' && VOID_ELEMENTS.has(tagName)) {
          break;
        }

        const frame: OpenFrame = {
          node: element,
          tagName,
          space,
          rawMode: getRawModeForTag(tagName, space),
        };

        this.stack.push(frame);

        if (tagName === 'template' && space === 'html' && node.content) {
          for (const child of node.content.children) {
            this.handleNode(child);
          }
        } else {
          for (const child of node.children) {
            this.handleNode(child);
          }
        }

        // Close back to this HAST element if it was not already popped by an inner raw end tag.
        const frameIndex = this.stack.lastIndexOf(frame);

        if (frameIndex !== -1) {
          this.popTo(frameIndex);
        }

        break;
      }

      default: {
        const custom = node as Nodes;

        if (!this.passThroughSet?.has(custom.type)) {
          throw new Error(`Cannot compile \`${custom.type}\` node`);
        }

        if ('children' in custom && isArray(custom.children)) {
          const parsed = parseRawHast({ type: 'root', children: custom.children }, this.options);

          this.appendNode({ ...custom, children: parsed.children } as RootContent);
        } else {
          this.appendNode({ ...custom } as RootContent);
        }

        break;
      }
    }
  }

  finish(): Root {
    this.popTo(1);

    return this.root;
  }
}

/**
 * Build a parsed HAST tree assuming `inspectRawNodes` has already confirmed
 * the presence of `raw` nodes and validated `passThrough` types.
 */
export const buildRawHast = ({ tree, options, passThroughSet }: BuildRawHastParams): Root => {
  const builder = new RawHtmlFragmentBuilder(options, passThroughSet);

  builder.handleNode(tree);

  return builder.finish();
};

/**
 * Parse embedded `raw` HTML nodes in a HAST tree into standard HAST nodes.
 *
 * Returns `tree` unchanged in O(N) without allocations when no `raw` nodes exist.
 */
export const parseRawHast = (tree: Root, options: RawParserOptions = {}): Root => {
  const passThroughSet =
    options.passThrough && options.passThrough.length > 0
      ? new Set(options.passThrough)
      : undefined;

  const { hasRaw, needsNormalize } = inspectRawNodes(tree, passThroughSet);

  if (!hasRaw) {
    return needsNormalize ? normalizeHastTree(tree) : tree;
  }

  return buildRawHast({ tree, options, passThroughSet });
};
