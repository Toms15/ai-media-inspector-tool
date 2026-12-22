# AI Media Inspector

A command-line tool (`aimi`) and a web page that find the AI-generation markers image files declare in their metadata, on your own computer. It uses the same detection rules as the [AI Media Inspector plugin](https://github.com/Toms15/ai-media-inspector) for WordPress.

**Under construction:** the command reads one file at a time, and only the main XMP packet of a JPEG. The page cannot scan images yet.

> [!WARNING]
> - **"No marker found" does not mean "not AI".** The tool reads only what a file declares, and metadata is often missing or removed.
> - **The tool does not guarantee compliance with the EU AI Act.**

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
| `packages/cli` | The `aimi` command, npm package `ai-media-inspector` |
| `packages/web` | The static web page |
| `vendor/ai-media-inspector` | The plugin repo, a git submodule used only for its fixture corpus |

To update the submodule: `git -C vendor/ai-media-inspector fetch && git -C vendor/ai-media-inspector checkout <commit>`, then commit `vendor/ai-media-inspector`.

## Licence

[MIT](LICENSE). The submodule keeps its own licence and is never part of a published package.
