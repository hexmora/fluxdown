/* eslint-disable no-console -- Report React Ink consumer verification in release logs. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { PackageArtifact } from './types.ts';

import { publicEntries } from './check-package.ts';

export const REACT_INK_PACKAGES = ['@fluxdown/react-ink-plugins', '@fluxdown/react-ink'];

export async function checkReactInkPacks(consumer: string, artifacts: PackageArtifact[]) {
  const specifiers = artifacts.flatMap(({ manifest, files }) =>
    publicEntries(manifest, files).map(
      ([entry]) => manifest.name + (entry === '.' ? '' : entry.slice(1)),
    ),
  );

  const imports = specifiers
    .map(
      (specifier, index) => `import * as Entry${index} from '${specifier}';

void Entry${index};`,
    )
    .join('\n');

  const typeSmoke = `
import { Fluxdown, type FluxdownProps, type FluxdownRef } from '@fluxdown/react-ink';
import { FluxdownLite } from '@fluxdown/react-ink/lite';
import { FluxdownRaw } from '@fluxdown/react-ink/raw';
import { PRESET_LITE_PLUGINS } from '@fluxdown/react-ink-plugins/lite';
import { ParagraphPlugin } from '@fluxdown/react-ink-plugins/plugins/paragraph';
import { ChunkRenderer } from '@fluxdown/react-ink-plugins/plugins/effect-chunk';
import { ScaleRenderer } from '@fluxdown/react-ink-plugins/plugins/effect-scale';
import { ShadRenderer } from '@fluxdown/react-ink-plugins/plugins/effect-shad';
import { SuffixRenderer } from '@fluxdown/react-ink-plugins/plugins/effect-suffix';
import type { IPluginItem } from '@fluxdown/react-base-plugins/typings';
import { createElement, createRef } from 'react';

const props: FluxdownProps = {
  text: '# Terminal',
  style: { paddingX: 1, borderStyle: 'round' },
  theme: 'dark',
};

const plugins: IPluginItem[] = [...PRESET_LITE_PLUGINS, ParagraphPlugin];

const ref = createRef<FluxdownRef>();

createElement(Fluxdown, { ...props, ref });

createElement(FluxdownLite, props);

createElement(FluxdownRaw, { ...props, plugins });

createElement(ChunkRenderer, { Raw: null, start: 0, duration: 400 }, 'chunk');

createElement(ScaleRenderer, { Raw: null, start: 0, duration: 400, from: 0, blur: 0.08 }, 'scale');

createElement(ShadRenderer, { Raw: null, leading: 'ready', active: 'incoming', isActive: true, maskWidth: 4 });

createElement(SuffixRenderer, { Raw: null, type: 'cursor' });

// @ts-expect-error Raw requires an explicit plugin selection.
createElement(FluxdownRaw, { text: 'ink consumer' });

// @ts-expect-error Ink containers accept Ink BoxProps rather than DOM class names.
createElement(FluxdownLite, { text: 'ink consumer', className: 'container' });
`;

  await writeFile(path.join(consumer, '__tests__', 'ink-types.mts'), imports + typeSmoke);

  await writeFile(
    path.join(consumer, 'tsconfig.ink.json'),
    JSON.stringify({
      compilerOptions: {
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        target: 'ES2022',
        lib: ['ES2022'],
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        jsx: 'react-jsx',
      },
      files: ['__tests__/ink-types.mts'],
    }),
  );

  const runtimeSmoke = `${specifiers.map((specifier) => `await import(${JSON.stringify(specifier)});`).join('\n')}
import { createElement } from 'react';
import { renderToString } from 'ink';
import { Fluxdown } from '@fluxdown/react-ink';
import { FluxdownLite } from '@fluxdown/react-ink/lite';
import { PRESET_LITE_PLUGINS } from '@fluxdown/react-ink-plugins/lite';
import { ParagraphPlugin } from '@fluxdown/react-ink-plugins/plugins/paragraph';

if (!PRESET_LITE_PLUGINS.includes(ParagraphPlugin)) {
  throw new Error('React Ink plugin identity differs between entries');
}

const liteOutput = renderToString(
  createElement(FluxdownLite, { text: '# Ink consumer\\n\\n**Terminal** renderer' }),
  { columns: 80 },
);

if (!liteOutput.includes('Ink consumer') || !liteOutput.includes('Terminal')) {
  throw new Error('React Ink Lite consumer did not render');
}

const fullOutput = renderToString(
  createElement(Fluxdown, { text: '$E = mc^2$ :rocket:', build: { tex: true } }),
  { columns: 80 },
);

if (!fullOutput.includes('mc²') || !fullOutput.includes('🚀')) {
  throw new Error('React Ink Full consumer did not render Unicode math and emoji');
}
`;

  const smokeFile = path.join(consumer, '__tests__', 'ink-smoke.mjs');

  await writeFile(smokeFile, runtimeSmoke);

  const result = spawnSync(process.execPath, [smokeFile], {
    cwd: consumer,
    encoding: 'utf8',
  });

  assert.equal(result.status, 0, result.stderr || result.stdout);

  const manifest = JSON.parse(
    await readFile(path.join(consumer, 'node_modules/@fluxdown/react-ink/package.json'), 'utf8'),
  );

  assert(!manifest.dependencies['react-dom'], 'React Ink components depend on React DOM');

  assert(
    !manifest.dependencies['@fluxdown/react-plugins'],
    'React Ink components depend on DOM slots',
  );

  console.log(`React Ink consumer OK: ${specifiers.length} ESM entries render through Ink`);
}
