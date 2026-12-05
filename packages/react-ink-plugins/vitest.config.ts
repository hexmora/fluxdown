import { createRequire } from 'node:module';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

const require = createRequire(import.meta.url);

const requireBasePlugins = createRequire(
  new URL('../react-base-plugins/package.json', import.meta.url),
);

const errorBoundaryEsm = path.join(
  path.dirname(requireBasePlugins.resolve('react-error-boundary')),
  'react-error-boundary.js',
);

export default defineConfig({
  oxc: { jsx: { development: false } },
  resolve: {
    alias: [
      { find: /^react$/, replacement: require.resolve('react') },
      { find: /^react\/jsx-runtime$/, replacement: require.resolve('react/jsx-runtime') },
      { find: /^react\/jsx-dev-runtime$/, replacement: require.resolve('react/jsx-dev-runtime') },
      { find: /^react-error-boundary$/, replacement: errorBoundaryEsm },
    ],
    dedupe: ['react', 'ink'],
  },
  test: {
    root: import.meta.dirname,
    environment: 'node',
    globals: true,
    include: ['src/**/*.test.{ts,tsx}'],
    server: {
      deps: {
        inline: [/react-error-boundary/, /packages\/react-/],
      },
    },
  },
});
