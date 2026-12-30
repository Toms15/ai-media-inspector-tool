# Security

## Report a flaw in private

Open [**Report a vulnerability**](https://github.com/Toms15/imprinta-tool/security/advisories/new) and say what happens, with which version, and how to see it again. If a file causes it, describe how to build one rather than attaching it: GitHub may let anyone who has its link open an attached file. Only you and the maintainer can read the report until it is published.

Please do not open a public issue for a flaw.

## Versions that get fixes

Only the latest: the last version of [`imprinta` on npm](https://www.npmjs.com/package/imprinta), and [the web page](https://toms15.github.io/imprinta-tool/) as it is online. A fix comes as a new version.

## What counts

The tool reads files that nobody has checked and, from version 1.4.0, the answers of the web servers you name. Neither must be able to do harm. These are flaws, for example:

- a file or an answer that runs code, makes the tool hang, or uses up the memory;
- text from a file or an answer that controls the terminal, runs as a formula in the CSV, or runs as code in the page;
- a request to an address found in the metadata of an image, or to a private address you did not write, or any request from the page after it has loaded;
- `imprinta mark` changing a file it should not touch;
- `--verify-signatures` starting a program that is not the one you installed or named, letting a file name pass for an option, or leaving an image from the web on the disk;
- a published package or page that is not what this repository builds.

## What does not

A marker that is missing, removed or false is not a flaw. The tool reports what a file declares about itself, and anyone can change that. "No marker found" never means "not AI", and the C2PA signature is not verified unless you ask for it. A flaw of `c2patool` itself, which is not part of this tool, goes to [its project](https://github.com/contentauth/c2patool). If the tool misreads a marker that is there, open [an issue](https://github.com/Toms15/imprinta-tool/issues).
