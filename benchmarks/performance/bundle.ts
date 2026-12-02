import type { Plugin } from 'esbuild';

import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

import type { PerformanceBundleMetrics } from '../type';

import { BENCHMARKS_ROOT, createWorkspaceDistPlugin } from './workspace';

const ENTRY_FILE_NAME = '__fluxdown_benchmark_entry__.mjs';

export interface MeasureBundleParams {
  code: string;

  external: string[];

  conditions?: string[];

  define?: Record<string, string>;

  plugins?: Plugin[];

  resolveDir?: string;
}

export const measureBrowserBundle = async ({
  code,
  external,
  conditions = ['browser', 'import', 'module', 'default'],
  define = {},
  plugins = [],
  resolveDir = BENCHMARKS_ROOT,
}: MeasureBundleParams): Promise<PerformanceBundleMetrics> => {
  const tempDir = await mkdtemp(join(tmpdir(), 'fluxdown-bench-bundle-'));

  const outDir = join(tempDir, 'out');

  const entryFile = join(tempDir, ENTRY_FILE_NAME);

  try {
    await mkdir(outDir, { recursive: true });

    await writeFile(entryFile, code, 'utf8');

    const result = await build({
      absWorkingDir: resolveDir,
      entryPoints: [entryFile],
      nodePaths: [join(resolveDir, 'node_modules')],
      bundle: true,
      minify: true,
      splitting: true,
      format: 'esm',
      platform: 'browser',
      target: 'es2022',
      conditions,
      external,
      outdir: outDir,
      metafile: true,
      define: {
        'process.env.NODE_ENV': '"production"',
        ...define,
      },
      loader: {
        '.css': 'css',
        '.woff': 'file',
        '.woff2': 'file',
        '.ttf': 'file',
        '.svg': 'file',
        '.png': 'file',
      },
      plugins: [createWorkspaceDistPlugin(conditions), ...plugins],
      logLevel: 'silent',
    });

    const outputs = result.metafile.outputs;

    const entryOutputKey = Object.keys(outputs).find((key) => {
      const entryPoint = outputs[key]?.entryPoint;

      return (
        typeof entryPoint === 'string' &&
        basename(entryPoint) === ENTRY_FILE_NAME &&
        key.endsWith('.js')
      );
    });

    if (!entryOutputKey) {
      throw new Error('Failed to locate entry output chunk in esbuild metafile');
    }

    const initialFiles = new Set<string>();

    const walkImports = (outputKey: string) => {
      if (initialFiles.has(outputKey)) {
        return;
      }

      initialFiles.add(outputKey);

      const meta = outputs[outputKey];

      if (!meta) {
        return;
      }

      for (const imp of meta.imports) {
        if (imp.kind === 'import-statement' && !imp.external && outputs[imp.path]) {
          walkImports(imp.path);
        }
      }
    };

    walkImports(entryOutputKey);

    let rawBytes = 0;

    let gzipBytes = 0;

    let brotliBytes = 0;

    let lazyBytes = 0;

    let lazyChunks = 0;

    for (const outputKey of Object.keys(outputs)) {
      if (!outputKey.endsWith('.js')) {
        continue;
      }

      const content = readFileSync(join(resolveDir, outputKey));

      if (initialFiles.has(outputKey)) {
        rawBytes += content.length;

        gzipBytes += gzipSync(content, { level: 9 }).length;

        brotliBytes += brotliCompressSync(content).length;
      } else {
        lazyBytes += content.length;

        lazyChunks += 1;
      }
    }

    return {
      rawBytes,
      gzipBytes,
      brotliBytes,
      lazyBytes,
      lazyChunks,
    };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
};
