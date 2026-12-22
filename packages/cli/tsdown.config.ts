import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: 'src/cli.ts',
  // The core is a devDependency, so it is bundled into the published file.
  fixedExtension: false,
  dts: false,
});
