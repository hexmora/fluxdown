import type { Plugin } from 'esbuild';

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BENCHMARKS_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const WORKSPACE_ROOT = resolve(BENCHMARKS_ROOT, '..');

const benchmarkRequire = createRequire(resolve(BENCHMARKS_ROOT, 'package.json'));

export const sha256 = (value: string | Buffer): string => {
  return createHash('sha256').update(value).digest('hex');
};

export const resolveInstalledVersion = (packageName: string): string => {
  const directManifestPath = resolve(BENCHMARKS_ROOT, 'node_modules', packageName, 'package.json');

  if (existsSync(directManifestPath)) {
    const manifest = JSON.parse(readFileSync(directManifestPath, 'utf8')) as {
      name?: string;
      version?: string;
    };

    if (manifest.name === packageName && manifest.version) {
      return manifest.version;
    }
  }

  let currentPath: string;

  try {
    currentPath = dirname(fileURLToPath(import.meta.resolve(packageName)));
  } catch {
    currentPath = dirname(benchmarkRequire.resolve(packageName));
  }

  while (currentPath !== dirname(currentPath)) {
    const manifestPath = join(currentPath, 'package.json');

    if (existsSync(manifestPath)) {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
        name?: string;
        version?: string;
      };

      if (manifest.name === packageName && manifest.version) {
        return manifest.version;
      }
    }

    currentPath = dirname(currentPath);
  }

  throw new Error(`Cannot resolve installed version for ${packageName}`);
};

export const getGitCommitSha = (): string => {
  return execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: WORKSPACE_ROOT,
    encoding: 'utf8',
  }).trim();
};

export const getLockfileSha256 = async (): Promise<string> => {
  const contents = await readFile(resolve(WORKSPACE_ROOT, 'pnpm-lock.yaml'));

  return sha256(contents);
};

const collectFilesRecursive = async (directory: string): Promise<string[]> => {
  const entries = await readdir(directory, { withFileTypes: true });

  const nested = await Promise.all(
    entries.map(async (entry): Promise<string[]> => {
      if (
        entry.name === 'node_modules' ||
        entry.name === 'dist' ||
        entry.name === '__tests__' ||
        entry.name.startsWith('.')
      ) {
        return [];
      }

      const fullPath = join(directory, entry.name);

      if (entry.isDirectory()) {
        return await collectFilesRecursive(fullPath);
      }

      return entry.isFile() ? [fullPath] : [];
    }),
  );

  return nested.flat();
};

export const getWorkspaceSourceHash = async (packageDirs: string[]): Promise<string> => {
  const fileGroups = await Promise.all(
    packageDirs.map(async (dir): Promise<string[]> => {
      const sourceDir = resolve(WORKSPACE_ROOT, dir, 'src');

      if (!existsSync(sourceDir)) {
        return [];
      }

      return await collectFilesRecursive(sourceDir);
    }),
  );

  const hashedEntries = await Promise.all(
    fileGroups.flat().map(async (file): Promise<[string, string]> => {
      const key = relative(WORKSPACE_ROOT, file);

      const digest = sha256(await readFile(file));

      return [key, digest];
    }),
  );

  const sorted = Object.fromEntries(
    hashedEntries.toSorted(([left], [right]) => left.localeCompare(right)),
  );

  return sha256(JSON.stringify(sorted));
};

type ExportTarget = string | { [condition: string]: ExportTarget };

interface WorkspacePackageRecord {
  dir: string;

  exportsMap: Record<string, ExportTarget>;

  fallbackEntry?: string;
}

const resolveExportCondition = (
  target: ExportTarget | undefined,
  conditions: string[],
): string | null => {
  if (!target) {
    return null;
  }

  if (typeof target === 'string') {
    return target;
  }

  for (const condition of conditions) {
    if (condition in target) {
      const resolved = resolveExportCondition(target[condition], conditions);

      if (resolved) {
        return resolved;
      }
    }
  }

  if ('default' in target) {
    return resolveExportCondition(target.default, conditions);
  }

  return null;
};

const loadWorkspacePackages = (): Map<string, WorkspacePackageRecord> => {
  const packagesDir = resolve(WORKSPACE_ROOT, 'packages');

  const records = new Map<string, WorkspacePackageRecord>();

  for (const entry of readdirSync(packagesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }

    const dir = join(packagesDir, entry.name);

    const manifestPath = join(dir, 'package.json');

    if (!existsSync(manifestPath)) {
      continue;
    }

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      name?: string;
      exports?: Record<string, ExportTarget>;
      module?: string;
      main?: string;
      publishConfig?: {
        exports?: Record<string, ExportTarget>;
        module?: string;
        main?: string;
      };
    };

    if (!manifest.name) {
      continue;
    }

    const exportsMap = manifest.publishConfig?.exports ?? manifest.exports ?? {};

    const fallbackEntry =
      manifest.publishConfig?.module ??
      manifest.publishConfig?.main ??
      manifest.module ??
      manifest.main;

    records.set(manifest.name, { dir, exportsMap, fallbackEntry });
  }

  return records;
};

export const resolveWorkspaceDistEntry = (
  specifier: string,
  packages: Map<string, WorkspacePackageRecord>,
  conditions: string[],
): string | null => {
  const normalized = specifier.replace(/^stative\s+\//, 'stative/');

  const packageName = normalized.startsWith('@')
    ? normalized.split('/').slice(0, 2).join('/')
    : normalized.split('/')[0]!;

  const record = packages.get(packageName);

  if (!record) {
    return null;
  }

  const subpath = `.${normalized.slice(packageName.length)}`;

  const direct = resolveExportCondition(record.exportsMap[subpath], conditions);

  if (direct) {
    return resolve(record.dir, direct);
  }

  for (const [pattern, target] of Object.entries(record.exportsMap)) {
    if (!pattern.includes('*')) {
      continue;
    }

    const [prefix, suffix] = pattern.split('*') as [string, string];

    if (subpath.startsWith(prefix) && subpath.endsWith(suffix)) {
      const resolved = resolveExportCondition(target, conditions);

      if (resolved) {
        const wildcard = subpath.slice(prefix.length, subpath.length - suffix.length);

        return resolve(record.dir, resolved.replace('*', wildcard));
      }
    }
  }

  if (subpath === '.' && record.fallbackEntry) {
    return resolve(record.dir, record.fallbackEntry);
  }

  return null;
};

export const createMarkstreamOptionalPeersPlugin = (): Plugin => {
  return {
    name: 'bench-markstream-optional-peers',
    setup(pluginBuild) {
      pluginBuild.onResolve(
        {
          filter:
            /^(?:@terrastruct\/d2|@antv\/infographic|stream-diffs|mermaid|katex|vue-i18n)(?:\/|$)/,
        },
        (args) => {
          if (args.importer.includes('markstream-')) {
            return { path: args.path, external: true };
          }

          return null;
        },
      );
    },
  };
};

export const createStubAssetsPlugin = (): Plugin => {
  return {
    name: 'bench-stub-assets',
    setup(pluginBuild) {
      pluginBuild.onResolve({ filter: /\.(?:s?css|less)(?:\?.*)?$/ }, (args) => ({
        path: args.path,
        namespace: 'bench-style',
      }));

      pluginBuild.onLoad({ filter: /.*/, namespace: 'bench-style' }, () => ({
        contents: 'export default new Proxy({}, { get: (_, key) => String(key) });',
        loader: 'js',
      }));

      pluginBuild.onResolve(
        { filter: /\.(?:svg|woff2?|ttf|png|jpe?g|webp)(?:\?.*)?$/ },
        (args) => ({
          path: args.path,
          namespace: 'bench-asset',
        }),
      );

      pluginBuild.onLoad({ filter: /.*/, namespace: 'bench-asset' }, () => ({
        contents: 'export default "";',
        loader: 'js',
      }));
    },
  };
};

export const createWorkspaceDistPlugin = (
  conditions: string[] = ['browser', 'import', 'module', 'default'],
): Plugin => {
  const packages = loadWorkspacePackages();

  return {
    name: 'fluxdown-workspace-dist',
    setup(pluginBuild) {
      pluginBuild.onResolve(
        { filter: /^(?:@fluxdown\/|fluxdown(?:\/|$)|stative(?:\s*\/|$))/ },
        (args) => {
          const resolved = resolveWorkspaceDistEntry(args.path, packages, conditions);

          if (!resolved) {
            return null;
          }

          return { path: resolved };
        },
      );
    },
  };
};
