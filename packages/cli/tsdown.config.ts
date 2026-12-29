import { readFileSync } from 'node:fs';
import { defineConfig, type Rolldown } from 'tsdown';
import { thirdPartyNotices } from '../../build/third-party-notices.ts';

export default defineConfig({
  entry: 'src/cli.ts',
  // Our own packages are not in package.json, so they are bundled into the published file.
  fixedExtension: false,
  dts: false,
  plugins: [thirdPartyNotices(), noWorkspaceNames()],
});

/**
 * Stops the build when what npm receives names our private packages. They are
 * not on npm, so someone else could register the names. npm links workspaces
 * anyway: package.json does not need to list them.
 */
function noWorkspaceNames(): Rolldown.Plugin {
  return {
    name: 'no-workspace-names',
    generateBundle(_options, bundle) {
      const code = Object.values(bundle).map((output) => (output.type === 'chunk' ? output.code : ''));
      const published = [readFileSync(new URL('package.json', import.meta.url), 'utf8'), ...code];
      if (published.some((text) => text.includes('@imprinta/'))) {
        this.error('package.json or the built file names a package @imprinta/…, which is not on npm: remove it.');
      }
    },
  };
}
