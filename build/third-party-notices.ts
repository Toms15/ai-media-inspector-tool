import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Rolldown } from 'vite';

const NOTICES = new URL('../THIRD-PARTY-NOTICES.txt', import.meta.url);
const NODE_MODULES = '/node_modules/';

/** Packages published without a licence file: their text is checked by hand when the version changes. */
const WITHOUT_LICENCE_FILE: readonly string[] = ['saxes'];

/**
 * Stops the build when a library that ends up in it is missing from
 * THIRD-PARTY-NOTICES.txt: its name and version on a line, and its licence
 * files word for word. So an update cannot leave the notices behind.
 */
export function thirdPartyNotices({ alsoUsed = [], publish = false }: {
  /** Packages whose code is in the result but is not a module of it, such as CSS. */
  readonly alsoUsed?: readonly string[];
  /** Puts the notices beside the built files. */
  readonly publish?: boolean;
} = {}): Rolldown.Plugin {
  return {
    name: 'third-party-notices',
    generateBundle(_options, bundle) {
      const notices = readFileSync(NOTICES, 'utf8');
      const lines = new Set(notices.split('\n'));
      const folders = new Set(alsoUsed.map(folderOf));
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue;
        for (const [id, { renderedLength }] of Object.entries(output.modules)) {
          if (renderedLength === 0) continue;
          // The bundler's own helpers.
          if (id.startsWith('\0rolldown/')) folders.add(folderOf('rolldown'));
          const start = id.lastIndexOf(NODE_MODULES) + NODE_MODULES.length;
          if (start < NODE_MODULES.length) continue;
          const [scope = '', name = ''] = id.slice(start).split('/');
          folders.add(id.slice(0, start) + (scope.startsWith('@') ? `${scope}/${name}` : scope));
        }
      }
      for (const folder of folders) {
        const { name, version } = JSON.parse(readFileSync(`${folder}/package.json`, 'utf8'));
        const files = readdirSync(folder).filter((file) => /^licen[cs]e/i.test(file));
        if (files.length === 0 && !WITHOUT_LICENCE_FILE.includes(name)) {
          this.error(`${name} ${version} has no licence file: find its licence, then name it in build/third-party-notices.ts.`);
        }
        const isListed =
          lines.has(`${name} ${version}`) &&
          files.every((file) => notices.includes(readFileSync(`${folder}/${file}`, 'utf8').trim()));
        if (!isListed) this.error(`THIRD-PARTY-NOTICES.txt needs a line "${name} ${version}" and the text of its licence.`);
      }
      if (publish) this.emitFile({ type: 'asset', fileName: 'THIRD-PARTY-NOTICES.txt', source: notices });
    },
  };
}

function folderOf(name: string): string {
  return fileURLToPath(new URL(`..${NODE_MODULES}${name}`, import.meta.url));
}
