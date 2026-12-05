/**
 * Group D: Streaming UX diagnostic projection (prefix vs settled final).
 * Reported strictly separately from Group A/B/C deterministic correctness metrics,
 * with transparent bucketing of inherent streaming ambiguity vs real leaks.
 */
import { sortBy } from '@fluxdown/utils';

import type { HastRoot } from '../../src';

export interface Unit {
  char: string;
  role: string;
}

const BLOCK_TAGS = new Set([
  'blockquote',
  'ul',
  'ol',
  'li',
  'table',
  'th',
  'td',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
]);

const INLINE_TAGS = new Set(['strong', 'em', 'del', 'a', 'img']);

interface HastNodeLike {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNodeLike[];
}

const isMath = (node: HastNodeLike): boolean => {
  const { className, dataType } = node.properties ?? {};

  return (
    /math/.test(String(dataType ?? '')) ||
    (Array.isArray(className) && className.some((name) => /math/.test(String(name))))
  );
};

export const projectUnits = (roots: HastRoot[]): Unit[] => {
  const units: Unit[] = [];

  const push = (text: string, blocks: string[], inline: string[], code: string) => {
    const role = [...blocks, ...inline, ...(code ? [code] : [])].join('/') || 'plain';

    for (const char of Array.from(text)) {
      if (!/\s/u.test(char)) {
        units.push({ char, role });
      }
    }
  };

  const visit = (node: HastNodeLike, blocks: string[], inline: string[], code: string) => {
    if (node.type === 'text' || node.type === 'raw') {
      push(node.value ?? '', blocks, inline, code);

      return;
    }

    if (node.type === 'element') {
      const tag = node.tagName ?? '';

      if (tag === 'input') {
        push(node.properties?.checked ? '☑' : '☐', blocks, inline, 'checkbox');

        return;
      }

      const nextBlocks = BLOCK_TAGS.has(tag) ? [...blocks, tag] : blocks;
      const nextInline = INLINE_TAGS.has(tag)
        ? sortBy([...new Set([...inline, tag])], (name) => name)
        : inline;
      let nextCode = code;

      if (isMath(node)) {
        nextCode = /inline/.test(String(node.properties?.dataType ?? '')) ? 'math' : 'math-display';
      } else if (tag === 'pre') {
        nextCode = 'code-block';
      } else if (tag === 'code' && !code) {
        nextCode = 'code-inline';
      }

      if (tag === 'img') {
        push('▣', nextBlocks, nextInline, nextCode);

        return;
      }

      for (const child of node.children ?? []) {
        visit(child, nextBlocks, nextInline, nextCode);
      }

      return;
    }

    for (const child of node.children ?? []) {
      visit(child, blocks, inline, code);
    }
  };

  for (const root of roots) {
    visit(root as unknown as HastNodeLike, [], [], '');
  }

  return units;
};

export interface UxFrameResult {
  leak: boolean;
  roleMismatch: boolean;
  badChar: boolean;
  bucket?: string;
}

const ALIGN_WINDOW = 160;

export const evaluateUxFrame = (prefix: string, frame: Unit[], final: Unit[]): UxFrameResult => {
  const extra: Unit[] = [];
  const roleMismatch: Array<{ char: string; frame: string; final: string }> = [];
  let badChar = false;
  let cursor = 0;

  for (const unit of frame) {
    if (unit.char === '\uFFFD' || /^[\uD800-\uDFFF]$/.test(unit.char)) {
      badChar = true;
    }

    let found = -1;
    const limit = Math.min(final.length, cursor + ALIGN_WINDOW);

    for (let index = cursor; index < limit; index += 1) {
      if (final[index]!.char === unit.char) {
        found = index;

        break;
      }
    }

    if (found === -1) {
      extra.push(unit);

      continue;
    }

    const target = final[found]!;

    if (target.role !== unit.role) {
      roleMismatch.push({ char: unit.char, frame: unit.role, final: target.role });
    }

    cursor = found + 1;
  }

  const leak = extra.length > 0;
  const role = roleMismatch.length > 0;

  if (!leak && !role && !badChar) {
    return { leak: false, roleMismatch: false, badChar: false };
  }

  // Transparent bucketing of UX diagnostics into inherent ambiguity vs residual leak.
  const firstRole = roleMismatch[0];
  const lastLine = prefix.slice(Math.max(prefix.lastIndexOf('\n'), prefix.lastIndexOf('\r')) + 1);
  const extraText = extra.map((unit) => unit.char).join('');
  let bucket = 'other';

  if (badChar) {
    bucket = 'badChar';
  } else if (
    firstRole &&
    firstRole.final.includes('table/th') &&
    !firstRole.frame.includes('table') &&
    !/^[\t >]*\|/.test(lastLine)
  ) {
    bucket = 'inherent-unpiped-table-header';
  } else if (
    /\[!\[[^\]]*\]\([^)]*$/.test(prefix) ||
    /\[(?:https?:|www\.|[^\]\s]+@)[^\]]*(?:\](?:\([^)]*)?)?$/.test(prefix.slice(-80))
  ) {
    bucket = 'autolink-in-non-paragraph-or-multiline';
  } else if (
    firstRole &&
    firstRole.final.includes('table') &&
    !firstRole.frame.includes('table') &&
    /^[\t >]*\|/.test(lastLine)
  ) {
    bucket = 'nested-piped-table-header';
  } else if (
    /(?:^|[\r\n])[\t >]*(?:[-+*]|\d+\.?)[ \t]*$/.test(prefix) &&
    /^[-+*.\d]+$/.test(extraText)
  ) {
    bucket = 'nested-list-marker';
  } else if (extraText === '!') {
    bucket = 'inherent-trailing-bang';
  } else if (/\*{4}|_{4}/.test(prefix.slice(-50)) && firstRole?.frame.includes('em/strong')) {
    bucket = 'inherent-quad-delimiter-transition';
  } else if (
    firstRole &&
    firstRole.frame.includes('table/td') &&
    !firstRole.final.includes('table/td')
  ) {
    bucket = 'inherent-ragged-overflow-cell';
  }

  return { leak, roleMismatch: role, badChar, bucket };
};

export interface UxTransitionResult {
  retracted: boolean;
  roleFlip: boolean;
}

export const evaluateUxTransition = (previous: Unit[], current: Unit[]): UxTransitionResult => {
  const length = Math.min(previous.length, current.length);
  let retracted = previous.length > current.length;
  let roleFlip = false;

  for (let index = 0; index < length; index += 1) {
    const left = previous[index]!;
    const right = current[index]!;

    if (left.char !== right.char) {
      retracted = true;

      break;
    }

    if (left.role !== right.role) {
      roleFlip = true;
    }
  }

  return { retracted, roleFlip };
};
