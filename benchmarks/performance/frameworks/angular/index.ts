import type { PluginItem } from '@babel/core';
import type { Plugin } from 'esbuild';

import linkerPlugin from '@angular/compiler-cli/linker/babel';
import { transformAsync } from '@babel/core';
import { build } from 'esbuild';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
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

const ANGULAR_EXTERNALS = [
  '@angular/core',
  '@angular/core/*',
  '@angular/common',
  '@angular/common/*',
  '@angular/platform-browser',
  '@angular/platform-browser/*',
  '@angular/compiler',
  'rxjs',
  'rxjs/*',
  'tslib',
];

const ANGULAR_SOURCE_DIRS = [
  'packages/stative',
  'packages/utils',
  'packages/types',
  'packages/hast',
  'packages/mdast',
  'packages/core-plugins',
  'packages/core',
  'packages/angular-plugins',
  'packages/angular',
];

interface CompiledAngularRuntime {
  mountAngularAdapter: (id: string) => Promise<MountedAdapter>;
}

const createAngularLinkerPlugin = (): Plugin => {
  return {
    name: 'bench-angular-linker',
    setup(pluginBuild) {
      pluginBuild.onLoad({ filter: /\.[cm]?js$/ }, async (args) => {
        const source = await readFile(args.path, 'utf8');

        if (!source.includes('ɵɵngDeclare')) {
          return null;
        }

        const transformed = await transformAsync(source, {
          filename: args.path,
          plugins: [linkerPlugin as unknown as PluginItem],
          compact: false,
          sourceMaps: false,
        });

        return {
          contents: transformed?.code ?? source,
          loader: 'js',
          resolveDir: dirname(args.path),
        };
      });
    },
  };
};

const createComarkOptionalPeersPlugin = (): Plugin => {
  return {
    name: 'bench-comark-optional-peers',
    setup(pluginBuild) {
      pluginBuild.onResolve({ filter: /^(?:beautiful-mermaid|shiki|katex)(?:\/|$)/ }, (args) => {
        if (args.importer.includes('comark')) {
          return { path: args.path, external: true };
        }

        return null;
      });
    },
  };
};

const buildAngularRuntimeBundle = async (outfile: string): Promise<void> => {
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
      ngDevMode: 'false',
    },
    plugins: [
      createWorkspaceDistPlugin(['browser', 'import', 'module', 'default']),
      createAngularLinkerPlugin(),
      createMarkstreamOptionalPeersPlugin(),
      createComarkOptionalPeersPlugin(),
      createStubAssetsPlugin(),
    ],
    logLevel: 'silent',
  });
};

export const runAngularPerformanceBenchmark = async (): Promise<PerformanceBenchmarkSnapshot> => {
  const domHandle = installBenchmarkDom();

  const tempDir = await mkdtemp(join(tmpdir(), 'fluxdown-bench-angular-'));

  const bundleFile = join(tempDir, 'runtime.cjs');

  try {
    await buildAngularRuntimeBundle(bundleFile);

    const runtimeRequire = createRequire(import.meta.url);

    const { mountAngularAdapter } = runtimeRequire(bundleFile) as CompiledAngularRuntime;

    const fluxdownVersion = resolveInstalledVersion('@fluxdown/angular');

    const angularDefine = { ngDevMode: 'false' };

    const adapters: PerformanceLibraryAdapter[] = [
      {
        id: 'fluxdown',
        name: 'Fluxdown Angular',
        packageName: '@fluxdown/angular',
        version: fluxdownVersion,
        source: 'https://github.com/hexmora/fluxdown',
        profile:
          'Angular full standalone entry; built-in GFM, math, safe HTML, and streaming syntax repair; smooth/effect disabled.',
        isFluxdown: true,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { Fluxdown } from '@fluxdown/angular'; export { Fluxdown };`,
            external: ANGULAR_EXTERNALS,
            define: angularDefine,
            plugins: [createAngularLinkerPlugin()],
          }),
        mount: () => mountAngularAdapter('fluxdown'),
      },
      {
        id: 'fluxdown-lite',
        name: 'Fluxdown Angular Lite',
        packageName: '@fluxdown/angular/lite',
        version: fluxdownVersion,
        source: 'https://github.com/hexmora/fluxdown',
        profile:
          'Angular lite standalone entry; built-in GFM, math, safe HTML, and streaming syntax repair without code-highlighter/diagram slots.',
        isFluxdown: true,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { FluxdownLite } from '@fluxdown/angular/lite'; export { FluxdownLite };`,
            external: ANGULAR_EXTERNALS,
            define: angularDefine,
            plugins: [createAngularLinkerPlugin()],
          }),
        mount: () => mountAngularAdapter('fluxdown-lite'),
      },
      {
        id: 'markstream-angular',
        name: 'markstream-angular',
        packageName: 'markstream-angular',
        version: resolveInstalledVersion('markstream-angular'),
        source:
          'https://github.com/Simon-He95/markstream-vue/tree/main/packages/markstream-angular',
        profile:
          'Streaming Angular standalone renderer with typewriter/fade/batching disabled and pre code blocks; final toggles on last chunk.',
        isFluxdown: false,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { NodeRenderer } from 'markstream-angular'; export { NodeRenderer };`,
            external: ANGULAR_EXTERNALS,
            define: angularDefine,
            plugins: [createAngularLinkerPlugin(), createMarkstreamOptionalPeersPlugin()],
          }),
        mount: () => mountAngularAdapter('markstream-angular'),
      },
      {
        id: 'comark-angular',
        name: '@comark/angular',
        packageName: '@comark/angular',
        version: resolveInstalledVersion('@comark/angular'),
        source: 'https://github.com/comarkdown/comark',
        profile:
          'Streaming Angular standalone Markdown renderer with Comark parser; streaming toggles off on final chunk.',
        isFluxdown: false,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { Markdown } from '@comark/angular'; export { Markdown };`,
            external: ANGULAR_EXTERNALS,
            define: angularDefine,
            plugins: [createAngularLinkerPlugin(), createComarkOptionalPeersPlugin()],
          }),
        mount: () => mountAngularAdapter('comark-angular'),
      },
      {
        id: 'ngx-markdown',
        name: 'ngx-markdown',
        packageName: 'ngx-markdown',
        version: resolveInstalledVersion('ngx-markdown'),
        source: 'https://github.com/jfcere/ngx-markdown',
        profile:
          'Angular marked wrapper with provideMarkdown() and default Angular DomSanitizer; full prefix rendered per chunk.',
        isFluxdown: false,
        streamingAware: false,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { MarkdownComponent, provideMarkdown } from 'ngx-markdown'; export { MarkdownComponent, provideMarkdown };`,
            external: ANGULAR_EXTERNALS,
            define: angularDefine,
            plugins: [createAngularLinkerPlugin()],
          }),
        mount: () => mountAngularAdapter('ngx-markdown'),
      },
    ];

    return await runFrameworkPerformanceBenchmark({
      framework: 'angular',
      frameworkPackage: '@angular/core',
      sourcePackageDirs: ANGULAR_SOURCE_DIRS,
      adapters,
      method:
        'Production Angular 22 (zoneless, APF-linked, enableProdMode) + JSDOM; esbuild browser ESM bundle (@angular/*/rxjs/tslib externalized, static entry graph); 3 interleaved rounds (forward/reverse adapter order) with warmup; streaming updates inputs and runs appRef.tick() (plus microtask settle for async parsers); coldFull runs 5 full mounts per round.',
    });
  } finally {
    domHandle.destroy();

    await rm(tempDir, { recursive: true, force: true });
  }
};
