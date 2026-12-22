# AI Media Inspector

A command-line tool (`aimi`) and a web page that find the AI-generation markers image files declare in their metadata, on your own computer. It uses the same detection rules as the [AI Media Inspector plugin](https://github.com/Toms15/ai-media-inspector) for WordPress.

**Under construction:** the command reads JPEG, WebP, AVIF and HEIC files, and not yet every marker in them; every other image format, PNG included, is reported as unsupported. The page cannot scan images yet.

> [!WARNING]
> - **"No marker found" does not mean "not AI".** The tool reads only what a file declares, and metadata is often missing or removed.
> - **The tool does not guarantee compliance with the EU AI Act.**

## Usage

```sh
aimi scan photos            # the images that need a look, then the counts
aimi scan --all photos a.jpg
```

Folders are scanned with their subfolders. Hidden files and folders and symlinks inside them are skipped, and files that are not images are ignored. Texts are in Italian or English, following `LC_ALL`, `LC_MESSAGES` or `LANG`.

| Exit code | Meaning |
| --- | --- |
| 0 | No image is generated, edited, to review or in error. It never means "no AI": unsupported images were not read, and they do not change the code |
| 1 | At least one is, or a folder could not be read |
| 2 | Usage error, such as a path that does not exist: nothing was scanned |
| 130 | Interrupted with Ctrl-C, after a partial Report |

## Development

You need Node 24 LTS, 24.15 or later (`.nvmrc`).

```sh
git clone --recurse-submodules https://github.com/Toms15/ai-media-inspector-tool.git
cd ai-media-inspector-tool
npm ci
npm run check
```

`npm run check` runs the typecheck and Vitest side by side, as CI does. `npm run build` builds the command and the page. In a clone or worktree without the submodule, run `git submodule update --init` first.

| Folder | Contents |
| --- | --- |
| `packages/core` | The detector: bytes in, Detection result out |
| `packages/report` | The Report's counts and texts, shared by the command and the page |
| `packages/cli` | The `aimi` command, npm package `ai-media-inspector` |
| `packages/web` | The static web page |
| `vendor/ai-media-inspector` | The plugin repo, a git submodule used only for its fixture corpus |

To update the submodule: `git -C vendor/ai-media-inspector fetch && git -C vendor/ai-media-inspector checkout <commit>`, then commit `vendor/ai-media-inspector`.

## Licence

[MIT](LICENSE). The submodule keeps its own licence and is never part of a published package.
