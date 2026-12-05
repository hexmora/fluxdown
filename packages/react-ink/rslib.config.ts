import { defineConfig } from '@rslib/core';

import { packageConfig } from '../../rslib.shared';

const entry = {
  raw: './src/packs/raw/index.tsx',
  lite: './src/packs/lite/index.tsx',
  full: './src/packs/full/index.tsx',
};

const config = packageConfig({ entry, jsxImportSource: 'react' });

export default defineConfig({
  ...config,
  lib: config.lib?.filter((lib) => lib.format === 'esm'),
});
