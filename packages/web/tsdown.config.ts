import { defineConfig } from 'tsdown';

// Published build: one ESM file plus bundled declarations. Dependencies stay external.
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'neutral',
  dts: { generator: 'tsgo' },
  clean: true,
});
