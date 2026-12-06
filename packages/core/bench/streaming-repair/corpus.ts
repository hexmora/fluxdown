/**
 * Frozen corpus for the unified streaming-repair differential fuzz & benchmark.
 * Merges curated fixtures from all three independent audits with seeded random
 * complex documents covering fences, GFM tables, lists/blockquotes, inline
 * formatting, LaTeX math, CJK punctuation, Emoji/ZWJ, and LF/CRLF/CR.
 */

export type Random = () => number;

/** mulberry32: deterministic, fast 32-bit PRNG. */
export const createRandom = (seed: number): Random => {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;

    let value = state;

    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

export const pick = <T>(random: Random, items: readonly T[]): T => {
  return items[Math.floor(random() * items.length)]!;
};

export const int = (random: Random, min: number, max: number): number => {
  return min + Math.floor(random() * (max - min + 1));
};

export type CorpusCategory = 'fixture' | 'fence' | 'table' | 'inline' | 'mixed';

export interface CorpusDocument {
  id: string;
  category: CorpusCategory;
  text: string;
}

/** Curated edge fixtures (seed-independent, deduplicated across all 3 audits). */
export const CURATED_FIXTURES: Array<{ id: string; text: string }> = [
  {
    id: 'fx-fence-list-basic',
    text: '- item\n  ```js\n  const a = 1;\n  ```\n- next',
  },
  {
    id: 'fx-fence-quote-mixed-tilde',
    text: '> quote\n> ~~~~python\n> print("中文")\n> ~~~\n> ```\n> ~~~~\n\nafter',
  },
  {
    id: 'fx-fence-nested-overindent',
    text: '   ```md\n   中文👩‍💻\n    ``\n   ```\n\n结束。',
  },
  {
    id: 'fx-fence-deep-list-nested',
    text: '1. one\n   - two\n     ````md\n     ```js\n     inner 🎉\n     ```\n     ````\n   - three',
  },
  {
    id: 'fx-fence-4space-blank',
    text: 'Run:\n\n    ```bash\n    npm i\n\n    npm test\n    ```\n\nDone 🎉',
  },
  {
    id: 'fx-fence-crlf-quote',
    text: '# 标题\r\n\r\n> ```\r\n> 中文🙂\r\n> ``\r\n> ```\r\n\r\n尾。',
  },
  {
    id: 'fx-fence-quote-list-tab',
    text: '> - item\n>\n>   ```\n>   body\n> \t``\n>   ```\n\nend',
  },
  {
    id: 'fx-table-escaped-code-math',
    text: '| a\\|b | `x\\|y` | $z\\|w$ |\n| --- | :---: | ---: |\n| x \\| y | `c\\|d` | $a\\|b$ |\n| 仅一列 |\n\n结束。',
  },
  {
    id: 'fx-table-closed-overflow-math',
    text: '| 标签 | 公式 |\n| --- | --- |\n| `a\\|b` | $x+1 |\n| 一 | 二 | $y+2 |\n\n结束。',
  },
  {
    id: 'fx-table-list-dash-collision-space',
    text: '# 前言\n\n旧段落。\n\n甲 | 乙\n- | -\n一 | 二\n    续行🙂\n- 下一项\n  > 引用\n  > ````\n  > 正文\n  > ````',
  },
  {
    id: 'fx-table-list-dash-collision-tab',
    text: '# 前言\n\n旧段落。\n\n甲 | 乙\n-\t| -\n一 | 二\n- 下一项',
  },
  {
    id: 'fx-table-nested-quote-list',
    text: '> value🇨🇳\n> - 表格\n>   - 日本語\n>     | h1 | h2 |\n>     | --- | --- |\n>     | **x** | [y](https://x.test) |',
  },
  {
    id: 'fx-table-list-container',
    text: '- list\n  | 名称 | 说明 | 🎉 |\n  |:--|:-:|--:|\n  | 一 | **二** | `a\\|b` |',
  },
  {
    id: 'fx-empty-para-indented-list',
    text: '    中文👩‍💻\n\n- item\n- next',
  },
  {
    id: 'fx-empty-para-prev-unclosed-strong',
    text: 'lead **未闭合\n\n--\n\nnext',
  },
  {
    id: 'fx-empty-para-prev-unclosed-math',
    text: '> $x+1\n>\n> - item',
  },
  {
    id: 'fx-inline-cjk-emoji-nested',
    text: '**粗体*斜体*粗体**，~~删除**加粗**~~。[**链接**](https://x.test)！![图](https://img.test/a.png)',
  },
  {
    id: 'fx-inline-bang-preserved',
    text: '注意 ! Bonjour ! 10 ! 中文**强调**，继续「*斜体*」和~~删除~~；🎉**表情🎉**👍🏽',
  },
  {
    id: 'fx-inline-container-continuation',
    text: '> - 引用列表 ~~[删除链接](https://x.test)~~ 和 **[粗体链接](https://x.test)**\n>   第二行 ~~[链接](https://x.test)~~ 结束',
  },
  {
    id: 'fx-inline-partial-upgrade-nested',
    text: 'x __**ab_cd**__ y *[「*t*」](https://x.test)* z，~~*~a~*~~ 完',
  },
  {
    id: 'fx-inline-autolink-label-badge',
    text: '参考 [https://example.test/docs](https://example.test/docs) 与 [www.example.test](https://example.test)。\n\n[![build](https://img.test/badge.svg)](https://ci.test) see ![图](https://img.test/a.png) **end**',
  },
  {
    id: 'fx-inline-autolink-negatives',
    text: '保留 <https://example.test> 与 &amp; [a](https://example.test/a_(1)) 与 \\![字面',
  },
  {
    id: 'fx-math-inline-display-pandoc',
    text: '行内公式 $E=mc^2$ 与 $\\frac{1}{2}$、\\(a+b\\)，以及\n\n$$\n\\int_0^1 x\\,dx\n$$\n\n\\[\nF=ma\n\\]\n\n结束',
  },
  {
    id: 'fx-math-4dollar-nested',
    text: '- 列表 $x^2$ **粗**\n  > 引用 `code` ~~del~~\n  > $$$$\n  > F=ma\n  > $$$\n  > $$$$\n\n尾段',
  },
];

const WORDS = [
  'alpha',
  'beta',
  'stream',
  '中文',
  '流式渲染',
  '表格',
  '代码块',
  '公式',
  '日本語',
  '한국어',
  '🎉',
  '👍🏽',
  '👨‍👩‍👧',
  '👩‍💻',
  '🇨🇳',
  'naïve',
  'snake_case',
];

const CJK_PUNCT = ['，', '。', '：', '；', '！', '？', '、', '「', '」'];

const words = (random: Random, min = 1, max = 3): string => {
  return Array.from({ length: int(random, min, max) }, () => pick(random, WORDS)).join(
    random() < 0.5 ? ' ' : '',
  );
};

const LINK_URLS = [
  'https://x.test/a',
  'https://例子.test/路径?q=1',
  '/rel/path_(1)',
  'mailto:a@b.c',
];

const IMAGE_URLS = ['https://img.test/a.png', '/img/图.png "标题"'];

const inline = (random: Random, depth = 0, allowLink = true): string => {
  const inner = (canLink = allowLink) =>
    depth < 1 && random() < 0.35 ? inline(random, depth + 1, canLink) : words(random);

  const forms: Array<() => string> = [
    () => `**${inner()}**`,
    () => `*${inner()}*`,
    () => `_${words(random)}_`,
    () => `__${inner()}__`,
    () => `***${words(random)}***`,
    () => `~~${inner()}~~`,
    () => `\`${words(random)}\``,
    () => `\`\` a\`b \`\``,
    () => `![${words(random)}](${pick(random, IMAGE_URLS)})`,
    () => `$${pick(random, ['x^2', 'a_i + b_j', String.raw`\frac{1}{2}`, String.raw`\sqrt{x}`])}$`,
    () => `${pick(random, CJK_PUNCT)}**${words(random)}**${pick(random, CJK_PUNCT)}`,
    () => `「*${words(random)}*」`,
    () => `<kbd>${words(random)}</kbd>`,
  ];

  if (allowLink) {
    forms.push(
      () => `[${inner(false)}](${pick(random, LINK_URLS)})`,
      () => `[${pick(random, ['https://x.test/a', 'www.x.test', 'a@b.co'])}](https://x.test/a)`,
      () => `[![${words(random)}](https://img.test/b.svg)](https://x.test/b)`,
    );
  }

  return pick(random, forms)();
};

const paragraph = (random: Random): string => {
  return Array.from({ length: int(random, 2, 4) }, () =>
    random() < 0.5 ? inline(random) : words(random),
  ).join(random() < 0.6 ? ' ' : pick(random, CJK_PUNCT));
};

const CODE_LINES = [
  'const a = `x`;',
  'echo "中文 🎉"',
  '| not | a | table |',
  '**not strong**',
  '$not math$',
  '~~~',
  '``',
];

const fence = (random: Random, indent: string): string => {
  const char = random() < 0.6 ? '`' : '~';
  const length = int(random, 3, 5);
  const marker = char.repeat(length);
  const pad = ' '.repeat(int(random, 0, 3));
  const lang = pick(random, ['', 'js', 'md', 'python']);
  const lines = Array.from({ length: int(random, 1, 3) }, () => {
    if (random() < 0.3) {
      return random() < 0.5
        ? ' '.repeat(int(random, 0, 5)) + char.repeat(length - 1)
        : (char === '`' ? '~' : '`').repeat(length);
    }

    return pick(random, CODE_LINES);
  });
  const closer = char.repeat(length + (random() < 0.3 ? 1 : 0));

  return [`${pad}${marker}${lang}`, ...lines, `${pad}${closer}`]
    .map((line) => `${indent}${line}`)
    .join('\n');
};

const cell = (random: Random): string => {
  const forms: Array<() => string> = [
    () => words(random, 1, 2),
    () => `${words(random, 1, 1)} \\| ${words(random, 1, 1)}`,
    () => '`a\\|b`',
    () => `\`${words(random, 1, 1)}\``,
    () => '$a\\|b$',
    () => '$x^2$',
    () => `**${words(random, 1, 2)}**`,
    () => `[${words(random, 1, 1)}](https://x.test/t)`,
    () => '',
  ];

  return pick(random, forms)();
};

const table = (random: Random, indent: string): string => {
  const columns = int(random, 2, 3);
  const edge = random() < 0.85;
  const row = (cells: string[]) => {
    const body = cells.join(' | ');

    return edge ? `| ${body} |` : body;
  };
  const header = row(Array.from({ length: columns }, () => words(random, 1, 1)));
  const delimiter = row(
    Array.from({ length: columns }, () => pick(random, ['---', ':---', '---:', ':-:'])),
  );
  const rows = Array.from({ length: int(random, 1, 3) }, () => {
    const count = random() < 0.2 ? int(random, 1, columns + 1) : columns;

    return row(Array.from({ length: count }, () => cell(random)));
  });

  return [header, delimiter, ...rows].map((line) => `${indent}${line}`).join('\n');
};

const blockMath = (random: Random, indent: string): string => {
  const body = pick(random, [
    String.raw`\sum_{i=1}^{n} i = \frac{n(n+1)}{2}`,
    String.raw`E = mc^2`,
  ]);

  return ['$$', body, '$$'].map((line) => `${indent}${line}`).join('\n');
};

type BlockKind = 'fence' | 'table' | 'inline' | 'math';

const block = (random: Random, kind: BlockKind, indent: string): string => {
  switch (kind) {
    case 'fence':
      return fence(random, indent);
    case 'table':
      return table(random, indent);
    case 'math':
      return blockMath(random, indent);
    default:
      return `${indent}${paragraph(random)}`;
  }
};

const container = (random: Random, kind: BlockKind): string => {
  const depth = int(random, 0, 2);

  if (depth === 0) {
    return block(random, kind, '');
  }

  if (random() < 0.2) {
    const indent = ' '.repeat(int(random, 4, 5));
    const marker = random() < 0.5 ? '- ' : '1. ';

    return `${indent}${marker}${words(random)}\n${block(random, kind, indent + ' '.repeat(marker.length))}`;
  }

  const lines: string[] = [];
  let prefix = '';

  for (let level = 0; level < depth; level += 1) {
    const choice = random();
    const marker = choice < 0.35 ? '> ' : choice < 0.7 ? '- ' : '1. ';

    lines.push(`${prefix}${marker}${words(random)}`);
    prefix += marker === '> ' ? '> ' : ' '.repeat(marker.length);
  }

  return `${lines.join('\n')}\n${block(random, kind, prefix)}`;
};

const KINDS: Record<Exclude<CorpusCategory, 'fixture'>, BlockKind[]> = {
  fence: ['fence', 'inline'],
  table: ['table', 'inline'],
  inline: ['inline', 'math'],
  mixed: ['fence', 'table', 'inline', 'math'],
};

const generateDocument = (random: Random, category: Exclude<CorpusCategory, 'fixture'>): string => {
  const parts = Array.from({ length: int(random, 2, 4) }, () =>
    container(random, pick(random, KINDS[category])),
  );

  if (random() < 0.4) {
    parts.unshift(`## ${words(random)} ${inline(random, 1, false)}`);
  }

  const eol = random() < 0.15 ? '\r\n' : random() < 0.08 ? '\r' : '\n';

  return parts.join(`${eol}${eol}`).replaceAll('\n', eol);
};

export interface CorpusOptions {
  seed: number;
  randomDocs: number;
}

export const buildCorpus = ({ seed, randomDocs }: CorpusOptions): CorpusDocument[] => {
  const random = createRandom(seed);
  const categories = ['fence', 'table', 'inline', 'mixed'] as const;
  const seen = new Set<string>();
  const corpus: CorpusDocument[] = [];

  for (const fixture of CURATED_FIXTURES) {
    if (!seen.has(fixture.text)) {
      seen.add(fixture.text);
      corpus.push({ id: fixture.id, category: 'fixture', text: fixture.text });
    }
  }

  for (let index = 0; index < randomDocs; index += 1) {
    const category = categories[index % categories.length]!;
    const text = generateDocument(random, category);

    if (!seen.has(text)) {
      seen.add(text);
      corpus.push({ id: `rnd-${category}-${index}`, category, text });
    }
  }

  return corpus;
};
