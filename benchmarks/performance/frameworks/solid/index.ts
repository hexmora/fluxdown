import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { PerformanceBenchmarkSnapshot } from '../../../type';
import type { MountedAdapter, PerformanceLibraryAdapter } from '../../runner';

import { measureBrowserBundle } from '../../bundle';
import { installBenchmarkDom } from '../../environment';
import { runFrameworkPerformanceBenchmark } from '../../runner';
import {
  BENCHMARKS_ROOT,
  createMarkstreamOptionalPeersPlugin,
  createStubAssetsPlugin,
  createWorkspaceDistPlugin,
  resolveInstalledVersion,
} from '../../workspace';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));

const SOLID_EXTERNALS = ['solid-js', 'solid-js/web', 'solid-js/store', 'solid-js/h'];

const SOLID_SOURCE_DIRS = [
  'packages/stative',
  'packages/utils',
  'packages/types',
  'packages/hast',
  'packages/mdast',
  'packages/core-plugins',
  'packages/core',
  'packages/solid-plugins',
  'packages/solid',
];

const SOLID_BROWSER_ENTRIES: Record<string, string> = {
  'solid-js': resolve(BENCHMARKS_ROOT, 'node_modules/solid-js/dist/solid.js'),
  'solid-js/web': resolve(BENCHMARKS_ROOT, 'node_modules/solid-js/web/dist/web.js'),
  'solid-js/store': resolve(BENCHMARKS_ROOT, 'node_modules/solid-js/store/dist/store.js'),
  'solid-js/h': resolve(BENCHMARKS_ROOT, 'node_modules/solid-js/h/dist/h.js'),
};

interface CompiledSolidRuntime {
  mountSolidAdapter: (id: string) => MountedAdapter;
}

const buildSolidRuntimeBundle = async (outfile: string): Promise<void> => {
  await build({
    absWorkingDir: BENCHMARKS_ROOT,
    entryPoints: [resolve(CURRENT_DIR, 'runtime.ts')],
    outfile,
    bundle: true,
    platform: 'browser',
    format: 'cjs',
    conditions: ['browser', 'import', 'module', 'default'],
    define: {
      'process.env.NODE_ENV': '"production"',
    },
    plugins: [
      createWorkspaceDistPlugin(['browser', 'import', 'module', 'default']),
      {
        name: 'dedupe-solid-browser',
        setup(pluginBuild) {
          pluginBuild.onResolve({ filter: /^solid-js(?:\/(?:web|store|h))?$/ }, (args) => {
            const target = SOLID_BROWSER_ENTRIES[args.path];

            if (!target) {
              return null;
            }

            return { path: target };
          });
        },
      },
      createMarkstreamOptionalPeersPlugin(),
      createStubAssetsPlugin(),
    ],
    logLevel: 'silent',
  });
};

export const runSolidPerformanceBenchmark = async (): Promise<PerformanceBenchmarkSnapshot> => {
  const domHandle = installBenchmarkDom();

  const tempDir = await mkdtemp(join(tmpdir(), 'fluxdown-bench-solid-'));

  const bundleFile = join(tempDir, 'runtime.cjs');

  try {
    await buildSolidRuntimeBundle(bundleFile);

    const runtimeRequire = createRequire(import.meta.url);

    const { mountSolidAdapter } = runtimeRequire(bundleFile) as CompiledSolidRuntime;

    const fluxdownVersion = resolveInstalledVersion('@fluxdown/solid');

    const adapters: PerformanceLibraryAdapter[] = [
      {
        id: 'fluxdown',
        name: 'Fluxdown Solid',
        packageName: '@fluxdown/solid',
        version: fluxdownVersion,
        source: 'https://github.com/hexmora/fluxdown',
        profile:
          'SolidJS full entry; built-in GFM, math, safe HTML, and streaming syntax repair; smooth/effect disabled.',
        isFluxdown: true,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { Fluxdown } from '@fluxdown/solid'; export { Fluxdown };`,
            external: SOLID_EXTERNALS,
          }),
        mount: () => mountSolidAdapter('fluxdown'),
      },
      {
        id: 'fluxdown-lite',
        name: 'Fluxdown Solid Lite',
        packageName: '@fluxdown/solid/lite',
        version: fluxdownVersion,
        source: 'https://github.com/hexmora/fluxdown',
        profile:
          'SolidJS lite entry; built-in GFM, math, safe HTML, and streaming syntax repair without code-highlighter/diagram slots.',
        isFluxdown: true,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { FluxdownLite } from '@fluxdown/solid/lite'; export { FluxdownLite };`,
            external: SOLID_EXTERNALS,
          }),
        mount: () => mountSolidAdapter('fluxdown-lite'),
      },
      {
        id: 'markstream-solid',
        name: 'markstream-solid',
        packageName: 'markstream-solid',
        version: resolveInstalledVersion('markstream-solid'),
        source: 'https://github.com/Simon-He95/markstream-vue/tree/main/packages/markstream-solid',
        profile:
          'Streaming SolidJS renderer with typewriter/fade/batching disabled and pre code blocks; final toggles on last chunk.',
        isFluxdown: false,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { NodeRenderer } from 'markstream-solid'; export { NodeRenderer };`,
            external: SOLID_EXTERNALS,
            plugins: [createMarkstreamOptionalPeersPlugin()],
          }),
        mount: () => mountSolidAdapter('markstream-solid'),
      },
      {
        id: 'solid-markdown',
        name: 'solid-markdown + GFM',
        packageName: 'solid-markdown',
        version: resolveInstalledVersion('solid-markdown'),
        source: 'https://github.com/andi23rosca/solid-markdown',
        profile:
          'Unified/remark/rehype SolidJS component with reconcile strategy and remark-gfm; full prefix rendered per chunk.',
        isFluxdown: false,
        streamingAware: false,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { SolidMarkdown } from 'solid-markdown'; import remarkGfm from 'remark-gfm'; export { SolidMarkdown, remarkGfm };`,
            external: SOLID_EXTERNALS,
          }),
        mount: () => mountSolidAdapter('solid-markdown'),
      },
      {
        id: 'markdown-to-jsx-solid',
        name: 'markdown-to-jsx (Solid)',
        packageName: 'markdown-to-jsx/solid',
        version: resolveInstalledVersion('markdown-to-jsx'),
        source: 'https://github.com/quantizor/markdown-to-jsx',
        profile: 'SolidJS entrypoint of markdown-to-jsx with GFM; full prefix rendered per chunk.',
        isFluxdown: false,
        streamingAware: false,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import Markdown from 'markdown-to-jsx/solid'; export { Markdown };`,
            external: SOLID_EXTERNALS,
          }),
        mount: () => mountSolidAdapter('markdown-to-jsx-solid'),
      },
    ];

    return await runFrameworkPerformanceBenchmark({
      framework: 'solid',
      frameworkPackage: 'solid-js',
      sourcePackageDirs: SOLID_SOURCE_DIRS,
      adapters,
      method:
        'Production SolidJS + JSDOM; esbuild browser ESM bundle (solid-js externalized, static entry graph); 3 interleaved rounds (forward/reverse adapter order) with warmup; streaming updates signals in batch() synchronously per chunk; coldFull runs 5 full mounts per round.',
    });
  } finally {
    domHandle.destroy();

    await rm(tempDir, { recursive: true, force: true });
  }
};
