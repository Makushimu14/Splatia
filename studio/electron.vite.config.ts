import { externalizeDepsPlugin, defineConfig } from 'electron-vite';

// @splatia/core is shipped as TypeScript source: it must be bundled, not externalized.
const bundledPackages = { exclude: ['@splatia/core'] };

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin(bundledPackages)],
  },
  preload: {
    plugins: [externalizeDepsPlugin(bundledPackages)],
  },
  renderer: {},
});
