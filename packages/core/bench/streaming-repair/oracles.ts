/**
 * Deterministic Group A boundary oracles (target: 0 failures after synthesis).
 * Covers:
 *  - Physical code-fence indentation under both `indentedCode: true` and `false`,
 *    including tabs, containers, and `cloneDeep` + `stripPositions` provenance checks.
 *  - Open GFM table-cell composition & trailing unpaired backslash in inline code.
 *  - Closed & overflow GFM table-cell math boundaries (ending on vs off).
 *  - Empty-paragraph cleanup without prematurely exposing preceding unclosed blocks.
 *  - Verified paragraph autolink labels, container continuations, nested delimiters,
 *    and negative tests (entities, escapes, angle autolinks, spaced `!`).
 */
import type { IRemarkPlugin } from '@fluxdown/types';
import type { Root, RootContent } from 'mdast';

import { ApplyRepairsRemarkPlugin } from '@fluxdown/core-plugins/plugins/remark/apply-repairs';
import { CjkRemarkPlugin } from '@fluxdown/core-plugins/plugins/remark/cjk';
import { SyntaxAutolinkRemarkPlugin } from '@fluxdown/core-plugins/plugins/remark/syntax-autolink';
import { SyntaxMathRemarkPlugin } from '@fluxdown/core-plugins/plugins/remark/syntax-math';
import { SyntaxPolicyRemarkPlugin } from '@fluxdown/core-plugins/plugins/remark/syntax-policy';
import { SyntaxStrikethroughRemarkPlugin } from '@fluxdown/core-plugins/plugins/remark/syntax-strikethrough';
import { SyntaxTableRemarkPlugin } from '@fluxdown/core-plugins/plugins/remark/syntax-table';
import { IncompleteCodeFenceRepairPlugin } from '@fluxdown/core-plugins/plugins/repair/incomplete-code-fence';
import { PRESET_REPAIR_PLUGINS } from '@fluxdown/core-plugins/presets/repair';
import { PluginPriority } from '@fluxdown/types';
import { cloneDeep, sortBy } from '@fluxdown/utils';
import remarkParse from 'remark-parse';
import { type Processor, unified } from 'unified';

import {
  buildPluggables,
  preparePluggables,
  sortPluginInstances,
  toPluggable,
} from '../../src/states/base/plugin-builder/exports';
import { LexerChunker } from '../../src/states/base/text-chunker/utils/chunker';
import { MarkdownCompiler } from '../../src/states/hast/block-compiler/exports';
import { astSignature, normalizeTree, PROFILES, renderSignature } from './core-driver';

export interface OracleCounter {
  checks: number;
  failures: number;
}

export interface OracleFailure {
  kind: string;
  detail: unknown;
}

export interface OracleReport {
  counters: Record<string, OracleCounter>;
  failures: OracleFailure[];
}

type AstProcessor = Processor<Root, undefined, undefined, undefined, undefined>;

const buildAstProcessor = (remarks: IRemarkPlugin[]): AstProcessor => {
  const ordered = sortBy(remarks, (plugin) => plugin.config.priority ?? PluginPriority.Default);
  let processor: AstProcessor = unified().use(remarkParse);

  for (const remark of ordered) {
    processor = processor.use(remark.plugin) as unknown as AstProcessor;
  }

  return processor.freeze();
};

const parseAst = (processor: AstProcessor, text: string): Root => {
  return processor.runSync(processor.parse(text), text) as Root;
};

const walk = (root: Root | RootContent, visit: (node: Root | RootContent) => void): void => {
  const pending: Array<Root | RootContent> = [root];

  while (pending.length > 0) {
    const node = pending.pop();

    if (!node) {
      continue;
    }

    visit(node);

    if ('children' in node) {
      for (let index = node.children.length - 1; index >= 0; index -= 1) {
        const child = node.children[index];

        if (child) {
          pending.push(child);
        }
      }
    }
  }
};

const codeValues = (tree: Root): string[] => {
  const values: string[] = [];

  walk(tree, (node) => {
    if (node.type === 'code') {
      values.push(node.value);
    }
  });

  return values;
};

const semanticTokens = (node: Root | RootContent, roles: string[] = []): unknown[] => {
  const next = ['emphasis', 'strong', 'delete', 'link', 'inlineCode', 'inlineMath'].includes(
    node.type,
  )
    ? sortBy([...roles, node.type], (name) => name)
    : roles;

  if ('value' in node) {
    return Array.from(node.value, (value) => ({ value, roles: next }));
  }

  if (node.type === 'image') {
    return [{ image: node.alt, url: node.url, roles: next }];
  }

  return 'children' in node ? node.children.flatMap((child) => semanticTokens(child, next)) : [];
};

const stripPositions = <T>(value: T): T => {
  if (Array.isArray(value)) {
    return value.map((item) => stripPositions(item)) as unknown as T;
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== 'position')
      .map(([key, item]) => [key, stripPositions(item)]),
  ) as T;
};

const FENCE_CONTEXTS = [
  { name: 'root', first: '', next: '' },
  { name: 'quote', first: '> ', next: '> ' },
  { name: 'quote2', first: '> > ', next: '> > ' },
  { name: 'list', first: '- item\n\n  ', next: '  ' },
  { name: 'quote-list', first: '> - item\n>\n>   ', next: '>   ' },
  { name: 'list-quote', first: '- item\n\n  > ', next: '  > ' },
  { name: 'ordered', first: '10. item\n\n    ', next: '    ' },
];

const wrap = (source: string, context: { first: string; next: string }): string => {
  return source
    .split('\n')
    .map((line, index) => (index ? context.next : context.first) + line)
    .join('\n');
};

const makeRichRemarks = (ending: boolean, indentedCode = true): IRemarkPlugin[] => {
  const config = { ...PROFILES.full, indentedCode, repairEnding: ending };
  const remarks = toPluggable(
    [
      CjkRemarkPlugin,
      [SyntaxPolicyRemarkPlugin, { indentedCode, setextHeading: true }],
      SyntaxAutolinkRemarkPlugin,
      SyntaxTableRemarkPlugin,
      SyntaxStrikethroughRemarkPlugin,
      SyntaxMathRemarkPlugin,
      [ApplyRepairsRemarkPlugin, { safe: false }],
    ],
    [],
  );
  const repairSources = toPluggable({}, PRESET_REPAIR_PLUGINS);
  const repairs = sortPluginInstances(
    preparePluggables(repairSources, { config, remarks, repairs: repairSources }).map((item) =>
      buildPluggables(item),
    ),
  );

  return sortPluginInstances(
    preparePluggables(remarks, {
      config: { ...config, patches: [] },
      remarks,
      repairs,
    }).map((item) => buildPluggables(item)),
  );
};

export const runDeterministicOracles = (): OracleReport => {
  const counters: Record<string, OracleCounter> = {};
  const failures: OracleFailure[] = [];

  const check = (kind: string, ok: boolean, detail: unknown) => {
    const entry = (counters[kind] ??= { checks: 0, failures: 0 });

    entry.checks += 1;

    if (!ok) {
      entry.failures += 1;

      if (failures.length < 120) {
        failures.push({ kind, detail });
      }
    }
  };

  // 1. Physical fence boundary oracle across BOTH `indentedCode: true` and `false`.
  for (const indentedCode of [true, false]) {
    const makeFenceProcessor = (repair: boolean) => {
      const config = { ...PROFILES.full, indentedCode, repairEnding: true };
      const policyPluggable = [
        SyntaxPolicyRemarkPlugin,
        { indentedCode, setextHeading: true },
      ] as const;
      const remarks = toPluggable([policyPluggable as never], []);
      const repairPluggables = repair
        ? preparePluggables(toPluggable([IncompleteCodeFenceRepairPlugin], []), {
            config,
            remarks,
            repairs: toPluggable([IncompleteCodeFenceRepairPlugin], []),
          }).map((item) => buildPluggables(item))
        : [];

      return buildAstProcessor([
        new SyntaxPolicyRemarkPlugin({ indentedCode, setextHeading: true }),
        new ApplyRepairsRemarkPlugin({ ending: true, safe: false, plugins: repairPluggables }),
      ]);
    };

    const rawFence = makeFenceProcessor(false);
    const repairedFence = makeFenceProcessor(true);
    const maxOpenerIndent = indentedCode ? 3 : 4;
    const maxCloserIndent = indentedCode ? 7 : 5;

    for (const context of FENCE_CONTEXTS) {
      for (const opener of ['```', '~~~~', '`````']) {
        for (let indent = 0; indent <= maxOpenerIndent; indent += 1) {
          for (let closerIndent = 0; closerIndent <= maxCloserIndent; closerIndent += 1) {
            for (const candidate of [opener.slice(1), opener[0] === '`' ? '~~' : '``']) {
              for (const ended of [false, true]) {
                const text = wrap(
                  `${' '.repeat(indent)}${opener}md\n${' '.repeat(indent)}中文👩‍💻\n${' '.repeat(closerIndent)}${candidate}${ended ? '\n' : ''}`,
                  context,
                );
                const raw = codeValues(parseAst(rawFence, text));
                const fixed = codeValues(parseAst(repairedFence, text));
                const partial =
                  !ended && (indentedCode ? closerIndent <= 3 : true) && candidate[0] === opener[0];
                const expected = partial ? raw.map((v) => v.slice(0, v.lastIndexOf('\n'))) : raw;

                check(
                  indentedCode ? 'fenceBoundaryIndentedOn' : 'fenceBoundaryIndentedOff',
                  JSON.stringify(fixed) === JSON.stringify(expected),
                  { indentedCode, context: context.name, text, fixed, expected },
                );
              }
            }
          }
        }
      }
    }

    // Tab + CRLF/CR + cloneDeep/stripPositions provenance check.
    if (indentedCode) {
      for (const [label, source, expectHide] of [
        ['tab-overindent', '   ```\n   code\n\t``', false],
        ['space-tab-overindent', ' ```\n code\n \t``', false],
        ['quote-tab-valid', '>\t```\n>\tcode\n>\t``', true],
        ['list-tab-valid', '- item\n\n  ```\n  code\n\t``', true],
        ['cr-tab-overindent', '  ````\r  中文🙂\r\t``', false],
      ] as const) {
        const raw = codeValues(parseAst(rawFence, source));
        const expected = expectHide ? raw.map((v) => v.slice(0, v.lastIndexOf('\n'))) : raw;
        const fixed = codeValues(parseAst(repairedFence, source));

        check('fenceTabAndClone', JSON.stringify(fixed) === JSON.stringify(expected), {
          label,
          source,
          fixed,
          expected,
        });

        // Verify cloned + stripped-position AST runs identically without WeakMap identity.
        const stripped = stripPositions(cloneDeep(parseAst(rawFence, source)));
        const plugin = new IncompleteCodeFenceRepairPlugin();
        const repairOnly = buildAstProcessor([
          new ApplyRepairsRemarkPlugin({ ending: true, safe: false, plugins: [plugin] }),
        ]);
        const clonedFixed = codeValues(repairOnly.runSync(stripped) as Root);

        check('fenceTabAndClone', JSON.stringify(clonedFixed) === JSON.stringify(expected), {
          label: `${label}-cloned`,
          source,
          clonedFixed,
          expected,
        });
      }
    }
  }

  // 2. Open GFM table-cell composition & trailing unpaired backslash in inline code.
  const liveFull = buildAstProcessor(makeRichRemarks(true, true));
  const sealedFull = buildAstProcessor(makeRichRemarks(false, true));

  for (const context of FENCE_CONTEXTS) {
    for (const markup of [
      '**中文 *嵌套* 👩‍💻**',
      '~~删除 **嵌套**~~',
      '[**中文 ![猫](img)**](url)',
      String.raw`\(\frac{中}{2}\)`,
      '$x+y$',
      String.raw`文字 \| 中文`,
      '`代码🙂`',
    ]) {
      for (let length = 1; length <= markup.length; length += 1) {
        const partial = markup.slice(0, length);
        const text = wrap(`| A | B |\n| --- | --- |\n| stable | ${partial}`, context);
        let cell: RootContent | undefined;

        walk(parseAst(liveFull, text), (node) => {
          if (node.type === 'tableCell') {
            cell = node;
          }
        });

        check(
          'openTableComposition',
          cell !== undefined &&
            JSON.stringify(semanticTokens(cell)) ===
              JSON.stringify(semanticTokens(parseAst(liveFull, partial))),
          { context: context.name, partial, cell },
        );
      }
    }

    // Trailing unpaired backslash in open table-cell inline code.
    const tablePrefix = wrap('| A | B |\n| --- | --- |\n| stable | ', context);

    for (const [tail, expected] of [
      ['`a\\', 'a'],
      ['`a\\|', 'a|'],
      ['`a\\|b', 'a|b'],
      ['`a\\\\', 'a\\\\'],
      ['`a\\\\\\', 'a\\\\'],
      ['`a\\ ', 'a\\ '],
    ] as const) {
      const codes: string[] = [];

      walk(parseAst(liveFull, tablePrefix + tail), (node) => {
        if (node.type === 'inlineCode') {
          codes.push(node.value);
        }
      });

      check('tableInlineCodeBackslash', JSON.stringify(codes) === JSON.stringify([expected]), {
        context: context.name,
        tail,
        codes,
        expected,
      });
    }
  }

  // 3. Closed and overflow GFM table-cell math boundaries.
  for (const context of FENCE_CONTEXTS) {
    for (const markup of [
      '$x',
      String.raw`\(x`,
      String.raw`\[x`,
      '$x|y$',
      '**$x',
      String.raw`~~\(x`,
    ]) {
      for (const suffix of ['|', '| ', '\n', '\r\n', '| extra |']) {
        const text = wrap(`| A | B |\n| --- | --- |\n| stable | ${markup}${suffix}`, context);
        const live = astSignature(parseAst(liveFull, text).children);
        const sealed = astSignature(parseAst(sealedFull, text).children);

        check('closedTableMath', live === sealed, { context: context.name, text });
      }
    }
  }

  // 4. Empty-paragraph removal safety + Codex counterexamples.
  const compiler = new MarkdownCompiler();
  const liveRemarks = makeRichRemarks(true, true);
  const sealedRemarks = makeRichRemarks(false, true);

  for (const marker of ['-', '- ', '+', '*', '2.', '--']) {
    const source = `    中文👩‍💻\n\n${marker}`;
    const chunks = new LexerChunker().chunk(source, PROFILES.full);
    const whole = compiler.build({ text: source, remarks: liveRemarks });
    const combined = chunks.map((text, index) =>
      compiler.build({ text, remarks: index === chunks.length - 1 ? liveRemarks : sealedRemarks }),
    );
    const hasEmptyP = whole.children.some(
      (node) => node.type === 'element' && node.tagName === 'p' && node.children.length === 0,
    );

    check(
      'emptyParagraphSafety',
      !hasEmptyP && renderSignature([whole]) === renderSignature(combined),
      { marker, source, hasEmptyP },
    );
  }

  // Preceding unclosed block MUST NOT be prematurely repaired when trailing marker paragraph is removed.
  for (const [label, source] of [
    ['prev-strong-dashdash', 'lead **未闭合\n\n--'],
    ['prev-strong-dash', 'lead **未闭合\n\n-'],
    ['prev-quote-math-dash', '> $x+1\n>\n> -'],
    ['prev-link-ordered', 'lead [链\n\n1.'],
  ] as const) {
    const live = parseAst(liveFull, source);
    const sealed = parseAst(sealedFull, source.replace(/\n\n?[^\n]*$/, ''));

    check('emptyParagraphSafety', astSignature(live.children) === astSignature(sealed.children), {
      label,
      source,
      live: normalizeTree(live.children),
      sealed: normalizeTree(sealed.children),
    });
  }

  // 5. Verified paragraph autolink labels + negative tests (including spaced `!` preservation).
  for (const [label, markup] of [
    ['url-label', 'see [https://example.test/a](https://example.test/a) end'],
    ['www-label', 'see [www.example.test](https://example.test) end'],
    ['email-label', 'see [a@example.test](mailto:a@example.test) end'],
    ['badge-img', 'x [![alt](https://img.test/a.png)](https://example.test) end'],
  ] as const) {
    const opener = markup.indexOf('[');
    const closer = markup.indexOf(') end') + 1;

    for (let offset = opener + 2; offset < closer; offset += 1) {
      const partial = markup.slice(0, offset);
      const textParts: string[] = [];

      walk(parseAst(liveFull, partial), (node) => {
        if (node.type === 'text') {
          textParts.push(node.value);
        }
      });

      const visible = textParts.join('').replace(/^see |^x /, '');

      check('autolinkLabelSafety', !/[[\]()]/.test(visible), { label, partial, visible });
    }
  }

  // Negative checks: spaced `!`, angle autolinks, entities, escapes must remain intact.
  for (const source of [
    '注意 !',
    'Bonjour !',
    '10 !',
    'Hello!',
    '<https://example.test>',
    'a &amp; [b](https://example.test)',
    String.raw`a \*literal\*`,
  ]) {
    const live = astSignature(parseAst(liveFull, source).children);
    const sealed = astSignature(parseAst(sealedFull, source).children);

    check('negativeSafety', live === sealed, { source });
  }

  return { counters, failures };
};
