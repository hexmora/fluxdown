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
  createStubAssetsPlugin,
  createWorkspaceDistPlugin,
  resolveInstalledVersion,
} from '../../workspace';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));

const REACT_EXTERNALS = ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'];

const REACT_SOURCE_DIRS = [
  'packages/stative',
  'packages/utils',
  'packages/types',
  'packages/hast',
  'packages/mdast',
  'packages/core-plugins',
  'packages/core',
  'packages/react-hooks',
  'packages/react-base-plugins',
  'packages/react-base',
  'packages/react-plugins',
  'packages/react',
];

interface CompiledReactRuntime {
  mountReactAdapter: (id: string) => MountedAdapter;
}

const buildReactRuntimeBundle = async (outfile: string): Promise<void> => {
  const benchmarkRequire = createRequire(resolve(BENCHMARKS_ROOT, 'package.json'));

  await build({
    absWorkingDir: BENCHMARKS_ROOT,
    entryPoints: [resolve(CURRENT_DIR, 'runtime.tsx')],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
    conditions: ['browser', 'import', 'module', 'default'],
    define: {
      'process.env.NODE_ENV': '"production"',
    },
    plugins: [
      createWorkspaceDistPlugin(['browser', 'import', 'module', 'default']),
      {
        name: 'dedupe-react',
        setup(pluginBuild) {
          pluginBuild.onResolve({ filter: /^(?:react|react-dom)(?:\/|$)/ }, (args) => ({
            path: benchmarkRequire.resolve(args.path),
            external: true,
          }));
        },
      },
      createStubAssetsPlugin(),
    ],
    logLevel: 'silent',
  });
};

export const runReactPerformanceBenchmark = async (): Promise<PerformanceBenchmarkSnapshot> => {
  const domHandle = installBenchmarkDom();

  const tempDir = await mkdtemp(join(tmpdir(), 'fluxdown-bench-react-'));

  const bundleFile = join(tempDir, 'runtime.cjs');

  try {
    await buildReactRuntimeBundle(bundleFile);

    const runtimeRequire = createRequire(import.meta.url);

    const { mountReactAdapter } = runtimeRequire(bundleFile) as CompiledReactRuntime;

    const fluxdownVersion = resolveInstalledVersion('fluxdown');

    const adapters: PerformanceLibraryAdapter[] = [
      {
        id: 'fluxdown',
        name: 'Fluxdown',
        packageName: 'fluxdown',
        version: fluxdownVersion,
        source: 'https://github.com/hexmora/fluxdown',
        profile:
          'React full entry; built-in GFM, math, safe HTML, and streaming syntax repair; smooth/effect disabled.',
        isFluxdown: true,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { Fluxdown } from 'fluxdown'; export { Fluxdown };`,
            external: REACT_EXTERNALS,
          }),
        mount: () => mountReactAdapter('fluxdown'),
      },
      {
        id: 'fluxdown-lite',
        name: 'Fluxdown Lite',
        packageName: 'fluxdown/lite',
        version: fluxdownVersion,
        source: 'https://github.com/hexmora/fluxdown',
        profile:
          'React lite entry; built-in GFM, math, safe HTML, and streaming syntax repair without code-highlighter/diagram slots.',
        isFluxdown: true,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { FluxdownLite } from 'fluxdown/lite'; export { FluxdownLite };`,
            external: REACT_EXTERNALS,
          }),
        mount: () => mountReactAdapter('fluxdown-lite'),
      },
      {
        id: 'fluxdown-raw',
        name: 'Fluxdown Raw',
        packageName: 'fluxdown/raw',
        version: fluxdownVersion,
        source: 'https://github.com/hexmora/fluxdown',
        profile:
          'React raw headless shell with FallbackPlugin and streaming syntax repair, without preset UI slots.',
        isFluxdown: true,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { FluxdownRaw } from 'fluxdown/raw'; import { FallbackPlugin } from '@fluxdown/react-plugins/plugins/fallback'; export { FluxdownRaw, FallbackPlugin };`,
            external: REACT_EXTERNALS,
          }),
        mount: () => mountReactAdapter('fluxdown-raw'),
      },
      {
        id: 'streamdown',
        name: 'Streamdown',
        packageName: 'streamdown',
        version: resolveInstalledVersion('streamdown'),
        source: 'https://github.com/vercel/streamdown',
        profile:
          'Official streaming mode with parseIncompleteMarkdown; completion switches to static mode; animation/controls disabled.',
        isFluxdown: false,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { Streamdown } from 'streamdown'; export { Streamdown };`,
            external: REACT_EXTERNALS,
          }),
        mount: () => mountReactAdapter('streamdown'),
      },
      {
        id: 'xmarkdown',
        name: 'Ant Design X Markdown',
        packageName: '@ant-design/x-markdown',
        version: resolveInstalledVersion('@ant-design/x-markdown'),
        source: 'https://ant-design-x.antgroup.com/x-markdowns/introduce',
        profile:
          'Official streaming mode with incompleteMarkdown=complete; typewriter and animation disabled.',
        isFluxdown: false,
        streamingAware: true,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import { XMarkdown } from '@ant-design/x-markdown'; export { XMarkdown };`,
            external: REACT_EXTERNALS,
          }),
        mount: () => mountReactAdapter('xmarkdown'),
      },
      {
        id: 'react-markdown',
        name: 'react-markdown + GFM',
        packageName: 'react-markdown',
        version: resolveInstalledVersion('react-markdown'),
        source: 'https://github.com/remarkjs/react-markdown',
        profile: 'ReactMarkdown with remark-gfm; full prefix rendered per chunk; no syntax repair.',
        isFluxdown: false,
        streamingAware: false,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import ReactMarkdown from 'react-markdown'; import remarkGfm from 'remark-gfm'; export { ReactMarkdown, remarkGfm };`,
            external: REACT_EXTERNALS,
          }),
        mount: () => mountReactAdapter('react-markdown'),
      },
      {
        id: 'markdown-to-jsx',
        name: 'markdown-to-jsx',
        packageName: 'markdown-to-jsx',
        version: resolveInstalledVersion('markdown-to-jsx'),
        source: 'https://github.com/quantizor/markdown-to-jsx',
        profile: 'Default Markdown component with GFM; full prefix rendered per chunk; no repair.',
        isFluxdown: false,
        streamingAware: false,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import Markdown from 'markdown-to-jsx'; export { Markdown };`,
            external: REACT_EXTERNALS,
          }),
        mount: () => mountReactAdapter('markdown-to-jsx'),
      },
      {
        id: 'marked-react',
        name: 'marked-react',
        packageName: 'marked-react',
        version: resolveInstalledVersion('marked-react'),
        source: 'https://github.com/sibiraj-s/marked-react',
        profile: 'Default Markdown component with gfm enabled; full prefix rendered per chunk.',
        isFluxdown: false,
        streamingAware: false,
        measureBundle: () =>
          measureBrowserBundle({
            code: `import Markdown from 'marked-react'; export { Markdown };`,
            external: REACT_EXTERNALS,
          }),
        mount: () => mountReactAdapter('marked-react'),
      },
    ];

    return await runFrameworkPerformanceBenchmark({
      framework: 'react',
      frameworkPackage: 'react',
      sourcePackageDirs: REACT_SOURCE_DIRS,
      adapters,
      method:
        'Production React 19 + JSDOM; esbuild browser ESM bundle (react/react-dom externalized, static entry graph); 3 interleaved rounds (forward/reverse adapter order) with warmup; streaming uses flushSync per chunk; coldFull runs 5 full mounts per round.',
    });
  } finally {
    domHandle.destroy();

    await rm(tempDir, { recursive: true, force: true });
  }
};
