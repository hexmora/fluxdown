import type { Plugin } from 'esbuild';

import { build, transform } from 'esbuild';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileModule } from 'svelte/compiler';

import type { PerformanceBenchmarkSnapshot } from '../../../type';
import type { MountedAdapter, PerformanceLibraryAdapter } from '../../runner';

import { measureBrowserBundle } from '../../bundle';
import { installBenchmarkDom } from '../../environment';
import { runFrameworkPerformanceBenchmark } from '../../runner';
import {
  BENCHMARKS_ROOT,
  createStubAssetsPlugin,
  createWorkspaceDistPlugin,
  resolveInstalledVersion,
} from '../../workspace';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));

const SVELTE_CONDITIONS = ['svelte', 'browser', 'import', 'module', 'default'];

const SVELTE_EXTERNALS = ['svelte', 'svelte/*'];

const SVELTE_DEFINES = {
  'import.meta.env.DEV': 'false',
  'import.meta.env.PROD': 'true',
  'import.meta.env.MODE': '"production"',
};

const SVELTE_SOURCE_DIRS = [
  'packages/stative',
  'packages/utils',
  'packages/types',
  'packages/hast',
  'packages/mdast',
  'packages/core-plugins',
  'packages/core',
  'packages/svelte-plugins',
  'packages/svelte',
];

interface CompiledSvelteRuntime {
  mountSvelteAdapter: (id: string) => MountedAdapter;
}

const createSvelteCompilerPlugin = (): Plugin => {
  return {
    name: 'bench-svelte-compiler',
    setup(pluginBuild) {
      pluginBuild.onLoad({ filter: /\.svelte$/ }, async (args) => {
        const source = await readFile(args.path, 'utf8');

        const compiled = compile(source, {
          filename: args.path,
          generate: 'client',
          dev: false,
          css: 'external',
        });

        return {
          contents: compiled.js.code,
          loader: 'js',
          resolveDir: dirname(args.path),
        };
      });

      pluginBuild.onLoad({ filter: /\.svelte\.[cm]?[jt]s$/ }, async (args) => {
        let source = await readFile(args.path, 'utf8');

        if (/\.svelte\.[cm]?ts$/.test(args.path)) {
          const stripped = await transform(source, {
            loader: 'ts',
            sourcefile: args.path,
          });

          source = stripped.code;
        }

        const compiled = compileModule(source, {
          filename: args.path,
          generate: 'client',
          dev: false,
        });

        return {
          contents: compiled.js.code,
          loader: 'js',
          resolveDir: dirname(args.path),
        };
      });
    },
  };
};

const buildSvelteRuntimeBundle = async (outfile: string): Promise<void> => {
  await build({
    absWorkingDir: BENCHMARKS_ROOT,
    entryPoints: [resolve(CURRENT_DIR, 'runtime.svelte.js')],
    outfile,
    bundle: true,
    platform: 'browser',
    format: 'cjs',
    conditions: SVELTE_CONDITIONS,
    define: {
      'process.env.NODE_ENV': '"production"',
      ...SVELTE_DEFINES,
    },
    plugins: [
      createWorkspaceDistPlugin(SVELTE_CONDITIONS),
      createSvelteCompilerPlugin(),
      createStubAssetsPlugin(),
    ],
    logLevel: 'silent',
  });
};

export const runSveltePerformanceBenchmark = async (): Promise<PerformanceBenchmarkSnapshot> => {
  const domHandle = installBenchmarkDom();

  const tempDir = await mkdtemp(join(tmpdir(), 'fluxdown-bench-svelte-'));

  const bundleFile = join(tempDir, 'runtime.cjs');

  try {
    await buildSvelteRuntimeBundle(bundleFile);

    const runtimeRequire = createRequire(import.meta.url);

    const { mountSvelteAdapter } = runtimeRequire(bundleFile) as CompiledSvelteRuntime;

    const fluxdownVersion = resolveInstalledVersion('@fluxdown/svelte');

    const adapters: PerformanceLibraryAdapter[] = [
      {
        id: 'fluxdown',
        name: 'Fluxdown Svelte',
        packageName: '@fluxdown/svelte',
        version: fluxdownVersion,
        source: 'https://github.com/hexmora/fluxdown',
        profile:
          'Svelte 5 full entry; built-in GFM, math, safe HTML, and streaming syntax repair; smooth/effect disabled.',
        isFluxdown: true,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { Fluxdown } from '@fluxdown/svelte'; export { Fluxdown };`,
            external: SVELTE_EXTERNALS,
            conditions: SVELTE_CONDITIONS,
            define: SVELTE_DEFINES,
            plugins: [createSvelteCompilerPlugin()],
          }),
        mount: () => mountSvelteAdapter('fluxdown'),
      },
      {
        id: 'fluxdown-lite',
        name: 'Fluxdown Svelte Lite',
        packageName: '@fluxdown/svelte/lite',
        version: fluxdownVersion,
        source: 'https://github.com/hexmora/fluxdown',
        profile:
          'Svelte 5 lite entry; built-in GFM, math, safe HTML, and streaming syntax repair without code-highlighter/diagram slots.',
        isFluxdown: true,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { FluxdownLite } from '@fluxdown/svelte/lite'; export { FluxdownLite };`,
            external: SVELTE_EXTERNALS,
            conditions: SVELTE_CONDITIONS,
            define: SVELTE_DEFINES,
            plugins: [createSvelteCompilerPlugin()],
          }),
        mount: () => mountSvelteAdapter('fluxdown-lite'),
      },
      {
        id: 'svelte-streamdown',
        name: 'svelte-streamdown',
        packageName: 'svelte-streamdown',
        version: resolveInstalledVersion('svelte-streamdown'),
        source: 'https://github.com/beynar/svelte-streamdown',
        profile:
          'Streaming Svelte 5 renderer with parseIncompleteMarkdown; completion toggles static mode; animation/controls disabled.',
        isFluxdown: false,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { Streamdown } from 'svelte-streamdown'; export { Streamdown };`,
            external: SVELTE_EXTERNALS,
            conditions: SVELTE_CONDITIONS,
            define: SVELTE_DEFINES,
            plugins: [createSvelteCompilerPlugin()],
          }),
        mount: () => mountSvelteAdapter('svelte-streamdown'),
      },
      {
        id: 'svelte-markdown',
        name: '@humanspeak/svelte-markdown',
        packageName: '@humanspeak/svelte-markdown',
        version: resolveInstalledVersion('@humanspeak/svelte-markdown'),
        source: 'https://github.com/humanspeak/svelte-markdown',
        profile:
          'Svelte 5 marked-based renderer with token caching; full prefix passed via source prop.',
        isFluxdown: false,
        streamingAware: false,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import SvelteMarkdown from '@humanspeak/svelte-markdown'; export { SvelteMarkdown };`,
            external: SVELTE_EXTERNALS,
            conditions: SVELTE_CONDITIONS,
            define: SVELTE_DEFINES,
            plugins: [createSvelteCompilerPlugin()],
          }),
        mount: () => mountSvelteAdapter('svelte-markdown'),
      },
      {
        id: 'svelte-exmarkdown',
        name: 'svelte-exmarkdown + GFM',
        packageName: 'svelte-exmarkdown',
        version: resolveInstalledVersion('svelte-exmarkdown'),
        source: 'https://github.com/ssssota/svelte-exmarkdown',
        profile:
          'Unified/remark/rehype Svelte 5 component with gfmPlugin; full prefix rendered per chunk.',
        isFluxdown: false,
        streamingAware: false,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import Markdown from 'svelte-exmarkdown'; import { gfmPlugin } from 'svelte-exmarkdown/gfm'; export { Markdown, gfmPlugin };`,
            external: SVELTE_EXTERNALS,
            conditions: SVELTE_CONDITIONS,
            define: SVELTE_DEFINES,
            plugins: [createSvelteCompilerPlugin()],
          }),
        mount: () => mountSvelteAdapter('svelte-exmarkdown'),
      },
    ];

    return await runFrameworkPerformanceBenchmark({
      framework: 'svelte',
      frameworkPackage: 'svelte',
      sourcePackageDirs: SVELTE_SOURCE_DIRS,
      adapters,
      method:
        'Production Svelte 5 (client compiled) + JSDOM; esbuild browser ESM bundle (svelte externalized, static entry graph); 3 interleaved rounds (forward/reverse adapter order) with warmup; streaming updates $state props with flushSync() per chunk; coldFull runs 5 full mounts per round.',
    });
  } finally {
    domHandle.destroy();

    await rm(tempDir, { recursive: true, force: true });
  }
};
