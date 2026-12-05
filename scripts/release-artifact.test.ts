import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ReleaseArtifactManifest } from './release-artifact.ts';
import type { AngularCheckResult, LynxCheckResult, SvelteCheckResult } from './types.ts';

import { validateReleaseManifest } from './release-artifact.ts';

function lynxVerification(names = ['@fluxdown/react-lynx']): LynxCheckResult {
  return {
    specifiers: names,
    typeEntries: names.length,
    nativeAssets: ['main.lynx.bundle'],
    webAssets: ['main.web.bundle'],
  };
}

function manifest(names = ['@fluxdown/react-lynx']): ReleaseArtifactManifest {
  return {
    schemaVersion: 1,
    repository: 'hexmora/fluxdown',
    sourceSha: 'a'.repeat(40),
    channel: 'stable',
    tag: 'latest',
    registry: 'https://registry.npmjs.org/',
    runId: '123',
    runAttempt: 1,
    publishable: false,
    tools: { node: '24.14.1', npm: '11.15.0', pnpm: '11.6.0', changesets: '3.0.2' },
    verification: { nodeEntries: 0, browser: [], lynx: lynxVerification(names) },
    packages: names.map((name, index) => ({
      name,
      version: '0.3.0',
      tarball: `tarballs/package-${index}.tgz`,
      sha256: 'a'.repeat(64),
      integrity: `sha512-${'A'.repeat(86)}==`,
      contentHash: 'b'.repeat(64),
      files: ['package.json'],
    })),
  };
}

test('accepts existing artifacts without Lynx evidence for recovery', () => {
  const artifact = manifest(['fluxdown', '@fluxdown/react-lynx']);

  artifact.verification = { nodeEntries: 4, browser: [] };

  assert.equal(validateReleaseManifest(artifact), artifact);
});

test('accepts Lynx-only artifacts after native, web, and declaration verification', () => {
  const artifact = manifest(['@fluxdown/react-lynx', '@fluxdown/react-lynx-plugins']);

  artifact.verification.lynx = lynxVerification([
    '@fluxdown/react-lynx',
    '@fluxdown/react-lynx/lite',
    '@fluxdown/react-lynx-plugins',
    '@fluxdown/react-lynx-plugins/plugins/tex-mathjax',
  ]);

  assert.equal(validateReleaseManifest(artifact), artifact);
});

test('accepts a mixed release with both Node and Lynx verification', () => {
  const artifact = manifest(['fluxdown', '@fluxdown/react-lynx']);

  artifact.verification.nodeEntries = 1;

  artifact.verification.lynx = lynxVerification();

  assert.equal(validateReleaseManifest(artifact), artifact);
});

test('accepts both Lynx frameworks after each package is verified', () => {
  const artifact = manifest([
    '@fluxdown/react-lynx',
    '@fluxdown/react-lynx-plugins',
    '@fluxdown/vue-lynx',
    '@fluxdown/vue-lynx-plugins',
  ]);

  assert.equal(validateReleaseManifest(artifact), artifact);
});

test('requires Vue Lynx evidence in a mixed Lynx release', () => {
  const artifact = manifest(['@fluxdown/react-lynx', '@fluxdown/vue-lynx']);

  artifact.verification.lynx = lynxVerification();

  assert.throws(() => validateReleaseManifest(artifact), /Missing Lynx package verification/);
});

test('accepts Lynx plugin packages with only subpath exports', () => {
  const artifact = manifest(['@fluxdown/react-lynx-plugins', '@fluxdown/vue-lynx-plugins']);

  artifact.verification.lynx = lynxVerification([
    '@fluxdown/react-lynx-plugins/base',
    '@fluxdown/react-lynx-plugins/full',
    '@fluxdown/vue-lynx-plugins/base',
    '@fluxdown/vue-lynx-plugins/full',
  ]);

  assert.equal(validateReleaseManifest(artifact), artifact);
});

test('requires separate evidence for renderer and plugin packages', () => {
  const artifact = manifest(['@fluxdown/react-lynx', '@fluxdown/react-lynx-plugins']);

  artifact.verification.lynx = lynxVerification(['@fluxdown/react-lynx/lite']);

  assert.throws(() => validateReleaseManifest(artifact), /Missing Lynx package verification/);
});

test('rejects zero consumer entries without Lynx verification', () => {
  const artifact = manifest();

  artifact.verification = { nodeEntries: 0, browser: [] };

  assert.throws(() => validateReleaseManifest(artifact), /Missing consumer verification/);
});

for (const name of ['fluxdown', '@fluxdown/react-native']) {
  test(`Lynx verification cannot replace Node verification for ${name}`, () => {
    const artifact = manifest(['@fluxdown/react-lynx', name]);

    artifact.verification.lynx = lynxVerification();

    assert.throws(() => validateReleaseManifest(artifact), /Missing consumer verification/);
  });
}

for (const nodeEntries of [-1, 0.5, NaN, Infinity, '0']) {
  test(`rejects invalid Node entry count ${String(nodeEntries)}`, () => {
    const artifact = manifest();

    assert.throws(
      () =>
        validateReleaseManifest({
          ...artifact,
          verification: { ...artifact.verification, nodeEntries },
        }),
      /Invalid Node consumer entry count/,
    );
  });
}

const incompleteEvidence = [
  ['empty object', {}],
  ['empty entries', { ...lynxVerification(), specifiers: [], typeEntries: 0 }],
  ['missing declarations', { ...lynxVerification(), typeEntries: undefined }],
  ['incomplete declarations', { ...lynxVerification(), typeEntries: 0 }],
  ['extra declarations', { ...lynxVerification(), typeEntries: 2 }],
  ['missing native bundle', { ...lynxVerification(), nativeAssets: undefined }],
  ['empty native bundles', { ...lynxVerification(), nativeAssets: [] }],
  ['missing web bundle', { ...lynxVerification(), webAssets: undefined }],
  ['empty web bundles', { ...lynxVerification(), webAssets: [] }],
  ['null evidence', null],
] as const;

for (const [label, lynx] of incompleteEvidence) {
  test(`rejects ${label}`, () => {
    const artifact = manifest();

    assert.throws(() =>
      validateReleaseManifest({
        ...artifact,
        verification: { ...artifact.verification, lynx },
      }),
    );
  });
}

for (const specifiers of [
  ['@fluxdown/react-lynx', '@fluxdown/react-lynx'],
  ['@fluxdown/react-lynx/lite'],
  ['@fluxdown/react-lynx', '@fluxdown/react-lynx-plugins'],
  ['@fluxdown/react-lynx', '@fluxdown/core'],
  ['@fluxdown/react-lynx', '@fluxdown/react-lynx-other'],
  ['@fluxdown/react-lynx', '@fluxdown/react-lynx/../core'],
  ['@fluxdown/react-lynx', '@fluxdown/react-lynx/'],
]) {
  test(`rejects entries outside the verified artifact: ${specifiers.join(', ')}`, () => {
    const artifact = manifest();

    artifact.verification.lynx = lynxVerification(specifiers);

    assert.throws(() => validateReleaseManifest(artifact));
  });
}

test('requires evidence for every Lynx package in the artifact', () => {
  const artifact = manifest(['@fluxdown/react-lynx', '@fluxdown/react-lynx-plugins']);

  artifact.verification.lynx = lynxVerification();

  assert.throws(() => validateReleaseManifest(artifact), /Missing Lynx package verification/);
});

for (const field of ['nativeAssets', 'webAssets'] as const) {
  for (const assets of [['main.bundle', 'main.bundle'], ['../main.bundle'], ['/main.bundle']]) {
    test(`rejects duplicate or unsafe ${field}: ${assets.join(', ')}`, () => {
      const artifact = manifest();

      artifact.verification.lynx = { ...lynxVerification(), [field]: assets };

      assert.throws(() => validateReleaseManifest(artifact));
    });
  }
}

test('validates supplied Lynx evidence even when Node checks passed', () => {
  const artifact = manifest();

  artifact.verification.nodeEntries = 1;

  artifact.verification.lynx = { ...lynxVerification(), webAssets: [] };

  assert.throws(() => validateReleaseManifest(artifact), /Missing Lynx webAssets/);
});

function taroVerification(names = ['@fluxdown/taro', '@fluxdown/taro-plugins']) {
  return names.flatMap((name) =>
    (['import', 'require'] as const).map((format) => ({
      specifier: name === '@fluxdown/taro-plugins' ? `${name}/lite` : name,
      format,
      cssAssets: ['static/css/consumer.css'],
      selectors: 4,
      cssBytes: 120,
    })),
  );
}

test('accepts Taro-only artifacts after both browser module formats load their styles', () => {
  const artifact = manifest(['@fluxdown/taro', '@fluxdown/taro-plugins']);

  artifact.verification = { nodeEntries: 0, browser: taroVerification() };

  assert.equal(validateReleaseManifest(artifact), artifact);
});

test('requires browser evidence for each Taro package even when Node entries passed', () => {
  const artifact = manifest(['fluxdown', '@fluxdown/taro', '@fluxdown/taro-plugins']);

  artifact.verification = { nodeEntries: 1, browser: taroVerification(['@fluxdown/taro']) };

  assert.throws(() => validateReleaseManifest(artifact), /Missing Taro browser verification/);
});

test('Taro browser evidence cannot replace Node verification for another renderer', () => {
  const artifact = manifest(['fluxdown', '@fluxdown/taro']);

  artifact.verification = { nodeEntries: 0, browser: taroVerification(['@fluxdown/taro']) };

  assert.throws(() => validateReleaseManifest(artifact), /Missing consumer verification/);
});

for (const field of ['cssBytes', 'selectors', 'cssAssets', 'format'] as const) {
  test(`rejects incomplete Taro browser evidence: ${field}`, () => {
    const artifact = manifest(['@fluxdown/taro']);

    const browser = taroVerification(['@fluxdown/taro']);

    artifact.verification = {
      nodeEntries: 0,
      browser: browser.map((entry) => ({ ...entry, [field]: undefined })),
    };

    assert.throws(() => validateReleaseManifest(artifact), /Missing Taro browser verification/);
  });
}

function angularVerification(
  names = ['@fluxdown/angular', '@fluxdown/angular-plugins'],
): AngularCheckResult {
  return {
    specifiers: names.flatMap((name) => {
      const entries =
        name === '@fluxdown/angular'
          ? ['', '/lite', '/raw']
          : ['/base', '/typings', '/full', '/lite', '/plugins/paragraph'];

      return entries.map((entry) => name + entry);
    }),
    declarations: true,
    aot: true,
    styles: true,
    rendered: true,
  };
}

for (const names of [
  ['@fluxdown/angular'],
  ['@fluxdown/angular-plugins'],
  ['@fluxdown/angular', '@fluxdown/angular-plugins'],
]) {
  test(`accepts Angular AOT consumer verification for ${names.join(', ')}`, () => {
    const artifact = manifest(names);

    artifact.verification = { nodeEntries: 0, browser: [], angular: angularVerification(names) };

    assert.equal(validateReleaseManifest(artifact), artifact);
  });
}

test('requires Angular verification even when Node entries passed', () => {
  const artifact = manifest(['@fluxdown/angular']);

  artifact.verification = { nodeEntries: 1, browser: [] };

  assert.throws(() => validateReleaseManifest(artifact), /Angular verification/);
});

test('Angular verification cannot replace verification for another package', () => {
  const artifact = manifest(['@fluxdown/angular', '@fluxdown/angular-plugins', '@fluxdown/core']);

  artifact.verification = { nodeEntries: 0, browser: [], angular: angularVerification() };

  assert.throws(() => validateReleaseManifest(artifact), /Missing consumer verification/);
});

for (const field of ['declarations', 'aot', 'styles', 'rendered'] as const) {
  test(`rejects missing Angular ${field} verification`, () => {
    const artifact = manifest(['@fluxdown/angular', '@fluxdown/angular-plugins']);

    artifact.verification = {
      nodeEntries: 0,
      browser: [],
      angular: { ...angularVerification(), [field]: false },
    };

    assert.throws(() => validateReleaseManifest(artifact), /Missing Angular .* verification/);
  });
}

for (const specifiers of [
  [],
  ['@fluxdown/angular', '@fluxdown/angular'],
  ['@fluxdown/angular', '@fluxdown/angular/lite'],
  ['@fluxdown/angular-plugins/base'],
  [...angularVerification().specifiers, '@fluxdown/angular-plugins-other/lite'],
  [...angularVerification().specifiers, '@fluxdown/angular-plugins/../core'],
]) {
  test(`rejects incomplete or unrelated Angular entries: ${specifiers.join(', ')}`, () => {
    const artifact = manifest(['@fluxdown/angular', '@fluxdown/angular-plugins']);

    artifact.verification = {
      nodeEntries: 0,
      browser: [],
      angular: { ...angularVerification(), specifiers },
    };

    assert.throws(() => validateReleaseManifest(artifact));
  });
}

function svelteVerification(): SvelteCheckResult {
  return {
    specifiers: ['@fluxdown/svelte', '@fluxdown/svelte/lite', '@fluxdown/svelte-plugins/lite'],
    client: true,
    server: true,
    declarations: true,
    styles: true,
  };
}

test('accepts Svelte-only artifacts after component, server, declaration, and style verification', () => {
  const artifact = manifest(['@fluxdown/svelte', '@fluxdown/svelte-plugins']);

  artifact.verification = { nodeEntries: 0, browser: [], svelte: svelteVerification() };

  assert.equal(validateReleaseManifest(artifact), artifact);
});

test('accepts mixed Svelte and Native artifacts when each selected package was verified', () => {
  const artifact = manifest([
    '@fluxdown/svelte',
    '@fluxdown/svelte-plugins',
    '@fluxdown/react-native',
  ]);

  artifact.verification = {
    nodeEntries: 0,
    browser: [],
    svelte: svelteVerification(),
    native: { packages: ['@fluxdown/react-native'] },
  };

  assert.equal(validateReleaseManifest(artifact), artifact);
});

test('accepts the Svelte plugin package through its subpath exports without a root entry', () => {
  const artifact = manifest(['@fluxdown/svelte-plugins']);

  artifact.verification = {
    nodeEntries: 0,
    browser: [],
    svelte: { ...svelteVerification(), specifiers: ['@fluxdown/svelte-plugins/lite'] },
  };

  assert.equal(validateReleaseManifest(artifact), artifact);
});

test('requires Native verification in a mixed Svelte and Native artifact', () => {
  const artifact = manifest([
    '@fluxdown/svelte',
    '@fluxdown/svelte-plugins',
    '@fluxdown/react-native',
  ]);

  artifact.verification = { nodeEntries: 0, browser: [], svelte: svelteVerification() };

  assert.throws(() => validateReleaseManifest(artifact), /Missing consumer verification/);
});

test('requires Svelte verification even when Node entries passed', () => {
  const artifact = manifest(['@fluxdown/svelte']);

  artifact.verification = { nodeEntries: 1, browser: [] };

  assert.throws(() => validateReleaseManifest(artifact), /Svelte verification/);
});

test('Svelte verification cannot replace verification for another package', () => {
  const artifact = manifest(['@fluxdown/svelte', '@fluxdown/svelte-plugins', '@fluxdown/core']);

  artifact.verification = { nodeEntries: 0, browser: [], svelte: svelteVerification() };

  assert.throws(() => validateReleaseManifest(artifact), /Missing consumer verification/);
});

for (const field of ['client', 'server', 'declarations', 'styles'] as const) {
  test(`rejects missing Svelte ${field} verification`, () => {
    const artifact = manifest(['@fluxdown/svelte', '@fluxdown/svelte-plugins']);

    artifact.verification = {
      nodeEntries: 0,
      browser: [],
      svelte: { ...svelteVerification(), [field]: false },
    };

    assert.throws(() => validateReleaseManifest(artifact), /Missing Svelte .* verification/);
  });
}

for (const specifiers of [
  [],
  ['@fluxdown/svelte', '@fluxdown/svelte'],
  ['@fluxdown/svelte'],
  ['@fluxdown/svelte', '@fluxdown/svelte-plugins-other/lite'],
  ['@fluxdown/svelte', '@fluxdown/svelte-plugins/../core'],
]) {
  test(`rejects incomplete or unrelated Svelte entries: ${specifiers.join(', ')}`, () => {
    const artifact = manifest(['@fluxdown/svelte', '@fluxdown/svelte-plugins']);

    artifact.verification = {
      nodeEntries: 0,
      browser: [],
      svelte: { ...svelteVerification(), specifiers },
    };

    assert.throws(() => validateReleaseManifest(artifact));
  });
}

test('accepts Native-only artifacts after the packed Native consumer passed', () => {
  const artifact = manifest(['@fluxdown/react-native']);

  artifact.verification = {
    nodeEntries: 0,
    browser: [],
    native: { packages: ['@fluxdown/react-native'] },
  };

  assert.equal(validateReleaseManifest(artifact), artifact);
});

for (const packages of [
  [],
  ['@fluxdown/react-native', '@fluxdown/react-native'],
  ['@fluxdown/react-native', '@fluxdown/react-native-plugins'],
  ['@fluxdown/core'],
]) {
  test(`rejects incomplete or unrelated Native packages: ${packages.join(', ')}`, () => {
    const artifact = manifest(['@fluxdown/react-native']);

    artifact.verification = { nodeEntries: 1, browser: [], native: { packages } };

    assert.throws(() => validateReleaseManifest(artifact));
  });
}

function uniAppVerification(specifiers = ['@fluxdown/uni-app', '@fluxdown/uni-app-plugins/full']) {
  return {
    specifiers,
    typeEntries: specifiers.length,
    compilerVersion: '3.0.0-5030320261023001',
    webAssets: ['assets/consumer.js', 'index.html'],
  };
}

test('accepts uni-app-only artifacts after strict declarations and official H5 compilation', () => {
  const artifact = manifest(['@fluxdown/uni-app', '@fluxdown/uni-app-plugins']);

  artifact.verification = { nodeEntries: 0, browser: [], uniApp: uniAppVerification() };

  assert.equal(validateReleaseManifest(artifact), artifact);
});

test('requires compiler evidence for uni-app even when Node verification passes', () => {
  const artifact = manifest(['fluxdown', '@fluxdown/uni-app']);

  artifact.verification = { nodeEntries: 10, browser: [] };

  assert.throws(() => validateReleaseManifest(artifact), /Invalid uni-app verification/);
});

test('accepts a release containing both target-compiled renderers without Node entries', () => {
  const artifact = manifest(['@fluxdown/react-lynx', '@fluxdown/uni-app']);

  artifact.verification = {
    nodeEntries: 0,
    browser: [],
    lynx: lynxVerification(),
    uniApp: uniAppVerification(['@fluxdown/uni-app']),
  };

  assert.equal(validateReleaseManifest(artifact), artifact);
});

test('uni-app compilation cannot replace other packages Node verification', () => {
  const artifact = manifest(['fluxdown', '@fluxdown/uni-app']);

  artifact.verification = {
    nodeEntries: 0,
    browser: [],
    uniApp: uniAppVerification(['@fluxdown/uni-app']),
  };

  assert.throws(() => validateReleaseManifest(artifact), /Missing consumer verification/);
});

for (const evidence of [
  { ...uniAppVerification(), compilerVersion: '' },
  { ...uniAppVerification(), typeEntries: 0 },
  { ...uniAppVerification(), webAssets: [] },
  { ...uniAppVerification(), webAssets: ['index.html'] },
  { ...uniAppVerification(), webAssets: ['../consumer.js', 'index.html'] },
  { ...uniAppVerification(), webAssets: ['consumer.js', 'consumer.js', 'index.html'] },
  uniAppVerification(['@fluxdown/uni-app']),
  uniAppVerification(['@fluxdown/uni-app', '@fluxdown/core']),
  uniAppVerification(['@fluxdown/uni-app', '@fluxdown/uni-app', '@fluxdown/uni-app-plugins/full']),
]) {
  test(`rejects incomplete uni-app evidence ${JSON.stringify(evidence)}`, () => {
    const artifact = manifest(['@fluxdown/uni-app', '@fluxdown/uni-app-plugins']);

    artifact.verification = { nodeEntries: 1, browser: [], uniApp: evidence };

    assert.throws(() => validateReleaseManifest(artifact));
  });
}

test('accepts React Ink-only artifacts after the packed React Ink consumer passed', () => {
  const artifact = manifest(['@fluxdown/react-ink', '@fluxdown/react-ink-plugins']);

  artifact.verification = {
    nodeEntries: 0,
    browser: [],
    reactInk: { packages: ['@fluxdown/react-ink', '@fluxdown/react-ink-plugins'] },
  };

  assert.equal(validateReleaseManifest(artifact), artifact);
});

test('requires React Ink verification even when Node entries passed', () => {
  const artifact = manifest(['fluxdown', '@fluxdown/react-ink']);

  artifact.verification = { nodeEntries: 10, browser: [] };

  assert.throws(() => validateReleaseManifest(artifact), /Invalid React Ink verification/);
});
