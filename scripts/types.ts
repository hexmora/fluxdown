export type ExportTarget = string | null | { [condition: string]: ExportTarget };

interface PackageEntryPoints {
  main?: string;
  module?: string;
  types?: string;
  exports?: Record<string, ExportTarget>;
}

export interface PackageManifest extends PackageEntryPoints {
  name: string;
  version: string;
  private?: boolean;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  publishConfig?: PackageEntryPoints & { access?: string; registry?: string };
}

export interface CheckedPackage {
  manifest: PackageManifest;
  files: string[];
  contentHash: string;
}

export interface PackageArtifact extends CheckedPackage {
  directory: string;
  tarball: string;
}

export interface WorkspacePackage {
  directory: string;
  source: string;
  manifest: PackageManifest;
}

export interface BrowserCheckResult {
  specifier: string;
  format: 'import' | 'require';
  cssAssets: string[];
  selectors: number;
  cssBytes: number;
}

export interface LynxCheckResult {
  specifiers: string[];
  typeEntries: number;
  nativeAssets: string[];
  webAssets: string[];
}

export interface SvelteCheckResult {
  specifiers: string[];
  client: boolean;
  server: boolean;
  declarations: boolean;
  styles: boolean;
}

export interface AngularCheckResult {
  specifiers: string[];
  declarations: boolean;
  aot: boolean;
  styles: boolean;
  rendered: boolean;
}

export interface ReactNativeCheckResult {
  packages: string[];
}

export interface ReactInkCheckResult {
  packages: string[];
}

export interface UniAppCheckResult {
  specifiers: string[];

  typeEntries: number;

  webAssets: string[];

  compilerVersion: string;
}
