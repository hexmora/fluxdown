import type { Element, Root, RootContent } from 'hast';
import type { Schema as SanitizationSchema } from 'hast-util-sanitize';

import { concat, defaultsBy, isArray, uniq } from '@fluxdown/utils';
import { defaultSchema } from 'rehype-sanitize';

import { sanitizeStyle } from './style';
import { canonicalProperty, createUrlFilter, normalizeProtocols } from './urls';

export interface CreateSchemaParams {
  allowedTags?: string[] | boolean;

  allowedProtocols?: string[];

  fallback?: SanitizationSchema;
}

const STRIPPED_TAGS = [
  'animate',
  'animatecolor',
  'animatemotion',
  'animatetransform',
  'annotation-xml',
  'applet',
  'base',
  'embed',
  'foreignobject',
  'link',
  'meta',
  'noembed',
  'noframes',
  'noscript',
  'object',
  'plaintext',
  'script',
  'set',
  'style',
  'template',
  'xmp',
];
const strippedTags = new Set(STRIPPED_TAGS);

const TAG_NAME = /^[a-z][\w.:-]*$/i;

const normalizeAllowedTags = (values: unknown): string[] => {
  if (!isArray(values)) {
    return [];
  }

  return values.flatMap((value: unknown) => {
    if (typeof value !== 'string') {
      return [];
    }

    const tag = value.trim();
    const lower = tag.toLowerCase();

    if (!TAG_NAME.test(tag) || lower === 'iframe' || strippedTags.has(lower)) {
      return [];
    }

    // HTML names are lowercase. Preserve the original spelling for SVG names.
    return tag === lower ? [tag] : [tag, lower];
  });
};

const DEFAULT_ALLOWED_TAGS = ['u', 'br', 'a', 'span', 'em'];

const DEFAULT_ALLOWED_ATTRS = [
  'dataParserPatch',
  'dataPatchKey',
  'dataPatchText',
  'dataType',
  'style',
  'className',
];

export const createSchema = ({
  allowedTags,
  allowedProtocols,
  fallback,
}: CreateSchemaParams): SanitizationSchema => {
  const extraTags = normalizeAllowedTags(allowedTags);

  const initialSchema = fallback ?? defaultSchema;

  const spanAttrs = uniq([...(initialSchema.attributes?.span ?? []), ...DEFAULT_ALLOWED_ATTRS]);

  const hrefProtocols = uniq(
    concat(
      normalizeProtocols(initialSchema.protocols?.href) ?? defaultSchema.protocols?.href ?? [],
      normalizeProtocols(allowedProtocols)?.filter((scheme) => scheme !== 'data') ?? [],
    ),
  );

  const srcProtocols = uniq(
    concat(normalizeProtocols(initialSchema.protocols?.src) ?? defaultSchema.protocols?.src ?? [], [
      'data',
    ]),
  );

  const aAttrs = uniq([...(initialSchema.attributes?.a ?? []), 'href', 'title']);

  const codeAttrs = uniq([...(initialSchema.attributes?.code ?? []), 'dataMeta']);

  const allTags = uniq(concat(initialSchema.tagNames ?? [], DEFAULT_ALLOWED_TAGS, extraTags));
  const tagNames = allTags.filter((tag) => !strippedTags.has(tag.toLowerCase()));
  const strip = uniq([
    ...(initialSchema.strip ?? []),
    ...STRIPPED_TAGS,
    ...(tagNames.includes('iframe') ? [] : ['iframe']),
    'foreignObject',
    'animateMotion',
    'animateTransform',
    'animateColor',
    ...allTags.filter((tag) => strippedTags.has(tag.toLowerCase())),
  ]);
  const clobber = uniq([...(defaultSchema.clobber ?? []), ...(initialSchema.clobber ?? [])]);
  const clobberPrefix = initialSchema.clobberPrefix || defaultSchema.clobberPrefix;

  const attributes = defaultsBy(
    {
      span: spanAttrs,
      a: aAttrs,
      code: codeAttrs,
    },
    initialSchema.attributes ?? {},
  );

  const protocols = defaultsBy(
    {
      href: hrefProtocols,
      src: srcProtocols,
    },
    initialSchema.protocols ?? {},
  );

  return defaultsBy<SanitizationSchema>(
    { tagNames, attributes, protocols, strip, clobber, clobberPrefix },
    initialSchema,
  );
};

type ElementFrame = {
  node: Root | Element;
  index: number;
  output?: RootContent[];
};

/** Remove blocked subtrees without rewriting the casing of retained elements. */
export const pruneBlockedElements = (tree: Root, schema: SanitizationSchema): Root => {
  if (!Array.isArray(tree?.children)) {
    return tree;
  }

  const allowIframe = schema.tagNames?.some((tag) => tag.toLowerCase() === 'iframe');
  const stack: ElementFrame[] = [{ node: tree, index: 0 }];

  while (stack.length > 0) {
    const frame = stack[stack.length - 1]!;
    const { node } = frame;

    if (frame.index >= node.children.length) {
      stack.pop();

      if (node.type === 'root') {
        return frame.output ? { ...node, children: frame.output } : node;
      }

      const parent = stack[stack.length - 1]!;

      if (frame.output) {
        (parent.output ??= parent.node.children.slice(0, parent.index - 1)).push({
          ...node,
          children: frame.output as Element['children'],
        });
      } else {
        parent.output?.push(node);
      }

      continue;
    }

    const child = node.children[frame.index++];

    if (!child) {
      continue;
    }

    if (child.type === 'element') {
      const tag = child.tagName.toLowerCase();

      if (strippedTags.has(tag) || (tag === 'iframe' && !allowIframe)) {
        frame.output ??= node.children.slice(0, frame.index - 1);
        continue;
      }

      if (Array.isArray(child.children) && child.children.length > 0) {
        stack.push({ node: child, index: 0 });
        continue;
      }
    }

    frame.output?.push(child);
  }

  return tree;
};

/** Apply URL and attribute policy to all surviving values, including required defaults. */
export const filterProperties = (tree: Root, schema: SanitizationSchema) => {
  const checkUrl = createUrlFilter(schema.protocols);
  const levels = [tree.children.values()];
  const clobber = new Set((schema.clobber ?? []).map(canonicalProperty));
  const prefix = schema.clobberPrefix ?? '';
  const prefixToken = (value: string) => (value.startsWith(prefix) ? value : prefix + value);

  while (levels.length > 0) {
    const next = levels[levels.length - 1]!.next();

    if (next.done) {
      levels.pop();
      continue;
    }

    const node = next.value;

    if (node.type === 'comment') {
      const close = node.value.indexOf('--!>');

      if (close >= 0) {
        node.value = node.value.slice(0, close);
      }

      continue;
    }

    if (node.type !== 'element') {
      continue;
    }

    const tag = node.tagName.toLowerCase();

    for (const key of Object.keys(node.properties)) {
      const property = canonicalProperty(key);
      const value = node.properties[key];

      if (
        property.startsWith('on') ||
        property === 'srcdoc' ||
        property === 'is' ||
        (tag === 'iframe' && (property === 'data' || property === 'srcset')) ||
        !checkUrl(tag, property, value)
      ) {
        delete node.properties[key];
      } else if (property === 'style') {
        const style = typeof value === 'string' ? sanitizeStyle(value) : null;

        if (style === null) {
          delete node.properties[key];
        } else {
          node.properties[key] = style;
        }
      } else if (prefix && clobber.has(property) && value !== null && value !== undefined) {
        // Upstream prefixes allowlisted values before adding required defaults.
        // Prefix any remaining references individually without stacking prefixes.
        node.properties[key] = Array.isArray(value)
          ? value.map((item) => prefixToken(String(item)))
          : property === 'arialabelledby' || property === 'ariadescribedby'
            ? String(value).replace(/\S+/g, prefixToken)
            : prefixToken(String(value));
      }
    }

    if (node.children.length > 0) {
      levels.push(node.children.values());
    }
  }
};

/** Keep generated footnote links aligned with IDs without disabling clobber protection. */
export const restoreFootnoteLinks = (tree: Root, schema: SanitizationSchema) => {
  if (!schema.clobber?.includes('id') || !schema.clobberPrefix) {
    return;
  }

  if (
    !tree.children.some(
      (node) => node.type === 'element' && Object.hasOwn(node.properties, 'dataFootnotes'),
    )
  ) {
    return;
  }

  const ids = new Set<string>();

  const links: Element[] = [];

  const nodes = [...tree.children];

  while (nodes.length > 0) {
    const node = nodes.pop();

    if (node?.type !== 'element') {
      continue;
    }

    if (typeof node.properties.id === 'string') {
      ids.add(node.properties.id);
    }

    if (
      Object.hasOwn(node.properties, 'dataFootnoteRef') ||
      Object.hasOwn(node.properties, 'dataFootnoteBackref')
    ) {
      links.push(node);
    }

    for (const child of node.children) {
      nodes.push(child);
    }
  }

  for (const link of links) {
    const href = link.properties.href;

    if (typeof href === 'string' && href.startsWith('#')) {
      const target = `${schema.clobberPrefix}${href.slice(1)}`;

      if (ids.has(target)) {
        link.properties.href = `#${target}`;
      }
    }
  }
};
