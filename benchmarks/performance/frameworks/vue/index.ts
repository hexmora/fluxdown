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

const VUE_EXTERNALS = ['vue'];

const VUE_DEFINES = {
  __VUE_OPTIONS_API__: 'true',
  __VUE_PROD_DEVTOOLS__: 'false',
  __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
};

const VUE_SOURCE_DIRS = [
  'packages/stative',
  'packages/utils',
  'packages/types',
  'packages/hast',
  'packages/mdast',
  'packages/core-plugins',
  'packages/core',
  'packages/vue-base-plugins',
  'packages/vue-base',
  'packages/vue-plugins',
  'packages/vue',
];

interface CompiledVueRuntime {
  mountVueAdapter: (id: string) => MountedAdapter;
}

const buildVueRuntimeBundle = async (outfile: string): Promise<void> => {
  const benchmarkRequire = createRequire(resolve(BENCHMARKS_ROOT, 'package.json'));

  await build({
    absWorkingDir: BENCHMARKS_ROOT,
    entryPoints: [resolve(CURRENT_DIR, 'runtime.ts')],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    conditions: ['browser', 'import', 'module', 'default'],
    define: {
      'process.env.NODE_ENV': '"production"',
      ...VUE_DEFINES,
    },
    plugins: [
      createWorkspaceDistPlugin(['browser', 'import', 'module', 'default']),
      {
        name: 'dedupe-vue',
        setup(pluginBuild) {
          pluginBuild.onResolve({ filter: /^vue$/ }, () => ({
            path: benchmarkRequire.resolve('vue'),
            external: true,
          }));
        },
      },
      createMarkstreamOptionalPeersPlugin(),
      createStubAssetsPlugin(),
    ],
    logLevel: 'silent',
  });
};

export const runVuePerformanceBenchmark = async (): Promise<PerformanceBenchmarkSnapshot> => {
  const domHandle = installBenchmarkDom();

  const tempDir = await mkdtemp(join(tmpdir(), 'fluxdown-bench-vue-'));

  const bundleFile = join(tempDir, 'runtime.cjs');

  try {
    await buildVueRuntimeBundle(bundleFile);

    const runtimeRequire = createRequire(import.meta.url);

    const { mountVueAdapter } = runtimeRequire(bundleFile) as CompiledVueRuntime;

    const fluxdownVersion = resolveInstalledVersion('@fluxdown/vue');

    const adapters: PerformanceLibraryAdapter[] = [
      {
        id: 'fluxdown',
        name: 'Fluxdown Vue',
        packageName: '@fluxdown/vue',
        version: fluxdownVersion,
        source: 'https://github.com/hexmora/fluxdown',
        profile:
          'Vue 3 full entry; built-in GFM, math, safe HTML, and streaming syntax repair; smooth/effect disabled.',
        isFluxdown: true,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { Fluxdown } from '@fluxdown/vue'; export { Fluxdown };`,
            external: VUE_EXTERNALS,
            define: VUE_DEFINES,
          }),
        mount: () => mountVueAdapter('fluxdown'),
      },
      {
        id: 'fluxdown-lite',
        name: 'Fluxdown Vue Lite',
        packageName: '@fluxdown/vue/lite',
        version: fluxdownVersion,
        source: 'https://github.com/hexmora/fluxdown',
        profile:
          'Vue 3 lite entry; built-in GFM, math, safe HTML, and streaming syntax repair without code-highlighter/diagram slots.',
        isFluxdown: true,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { FluxdownLite } from '@fluxdown/vue/lite'; export { FluxdownLite };`,
            external: VUE_EXTERNALS,
            define: VUE_DEFINES,
          }),
        mount: () => mountVueAdapter('fluxdown-lite'),
      },
      {
        id: 'markstream-vue',
        name: 'markstream-vue',
        packageName: 'markstream-vue',
        version: resolveInstalledVersion('markstream-vue'),
        source: 'https://github.com/Simon-He95/markstream-vue',
        profile:
          'Streaming Vue 3 renderer with typewriter/fade/batching disabled and pre code blocks; final toggles on last chunk.',
        isFluxdown: false,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { MarkdownRender } from 'markstream-vue'; export { MarkdownRender };`,
            external: VUE_EXTERNALS,
            define: VUE_DEFINES,
            plugins: [createMarkstreamOptionalPeersPlugin()],
          }),
        mount: () => mountVueAdapter('markstream-vue'),
      },
      {
        id: 'crazydos-vue-markdown',
        name: '@crazydos/vue-markdown',
        packageName: '@crazydos/vue-markdown',
        version: resolveInstalledVersion('@crazydos/vue-markdown'),
        source: 'https://github.com/shunnNet/vue-markdown',
        profile:
          'Unified/remark/rehype Vue 3 component with remark-gfm; full prefix rendered per chunk.',
        isFluxdown: false,
        streamingAware: false,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { VueMarkdown } from '@crazydos/vue-markdown'; import remarkGfm from 'remark-gfm'; export { VueMarkdown, remarkGfm };`,
            external: VUE_EXTERNALS,
            define: VUE_DEFINES,
          }),
        mount: () => mountVueAdapter('crazydos-vue-markdown'),
      },
      {
        id: 'vue-markdown-render',
        name: 'vue-markdown-render',
        packageName: 'vue-markdown-render',
        version: resolveInstalledVersion('vue-markdown-render'),
        source: 'https://github.com/cloudacy/vue-markdown-render',
        profile: 'markdown-it wrapper for Vue 3; full prefix rendered per chunk; no syntax repair.',
        isFluxdown: false,
        streamingAware: false,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import VueMarkdown from 'vue-markdown-render'; export { VueMarkdown };`,
            external: VUE_EXTERNALS,
            define: VUE_DEFINES,
          }),
        mount: () => mountVueAdapter('vue-markdown-render'),
      },
      {
        id: 'markdown-to-jsx-vue',
        name: 'markdown-to-jsx (Vue)',
        packageName: 'markdown-to-jsx/vue',
        version: resolveInstalledVersion('markdown-to-jsx'),
        source: 'https://github.com/quantizor/markdown-to-jsx',
        profile: 'Vue 3 entrypoint of markdown-to-jsx with GFM; full prefix rendered per chunk.',
        isFluxdown: false,
        streamingAware: false,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import Markdown from 'markdown-to-jsx/vue'; export { Markdown };`,
            external: VUE_EXTERNALS,
            define: VUE_DEFINES,
          }),
        mount: () => mountVueAdapter('markdown-to-jsx-vue'),
      },
    ];

    return await runFrameworkPerformanceBenchmark({
      framework: 'vue',
      frameworkPackage: 'vue',
      sourcePackageDirs: VUE_SOURCE_DIRS,
      adapters,
      method:
        'Production Vue 3 + JSDOM; esbuild browser ESM bundle (vue externalized, static entry graph); 3 interleaved rounds (forward/reverse adapter order) with warmup; streaming awaits nextTick per chunk; coldFull runs 5 full mounts per round.',
    });
  } finally {
    domHandle.destroy();

    await rm(tempDir, { recursive: true, force: true });
  }
};
