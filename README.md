# Imprinta – AI Image Provenance

Finds the AI-generation markers that image files declare in their metadata, on your own computer. It can also write one, when you know that an image was made or edited with AI and the file does not say so. Two separate products have this name:

- **This one is a command, `imprinta`, and a web page.** They check files and folders on your computer, without WordPress. The command also checks the images of a web page, or one image on the web, by its address.
- **For the images of a WordPress site,** you need the [Imprinta plugin for WordPress](https://github.com/Toms15/imprinta-ai-image-provenance) instead.

Both use the same detection rules.

- **On the web, with nothing to install:** <https://toms15.github.io/imprinta-tool/>
- **In a terminal,** with [Node.js](https://nodejs.org) 24 or later: `npx imprinta scan photos`

It reads JPEG, PNG, WebP, AVIF and HEIC files, and no other image format. It writes only to JPEG, PNG and WebP.

What changed in each version: [changelog](https://github.com/Toms15/imprinta-tool/blob/main/CHANGELOG.md).

## What it cannot tell

- **"No marker found" does not mean "not AI".** The tool reads only the metadata, which is what a file declares about itself. It does not look at the picture, so it cannot recognise an AI image by sight.
- **Metadata is often lost.** Many CDNs, image optimizers, social networks and messaging apps remove it. Check the original file when you can.
- **C2PA signatures are not verified, unless you ask the command to.** What a manifest declares counts as it is written, and could have been altered. With `--verify-signatures` the command [checks them with `c2patool`](#checking-the-signatures), a separate program. Even a valid signature does not mean that the content is true.
- **The tool does not guarantee compliance with the EU AI Act.**

## The command

Run it without installing it, or install it to have the `imprinta` command everywhere:

```sh
npx imprinta scan photos

npm install --global imprinta
imprinta scan photos
```

```sh
imprinta scan photos            # the images that need a look or a second check, then the counts
imprinta scan photo.jpg         # one file: why it has its status
imprinta scan https://example.com/photo.jpg   # an image on the web, by its address
imprinta scan https://example.com/article     # the images of a web page
imprinta scan --all photos a.jpg
imprinta scan --csv photos > report.csv
imprinta scan --json photos > report.json
imprinta scan --verify-signatures photos      # also checks the C2PA signatures, with c2patool
imprinta --help
imprinta --version
```

| Option | What it does |
| --- | --- |
| `--all` | Lists every image, and not only those that need a look or have Content Credentials only online |
| `--json` | Prints every image as JSON, for scripts |
| `--csv` | Prints every image as CSV, for a spreadsheet |
| `--verify-signatures` | Checks the signatures of Content Credentials (C2PA) with [`c2patool`](#checking-the-signatures), which you install |
| `--c2patool <path>` | Where `c2patool` is, when it is not among the installed programs. Only with `--verify-signatures` |
| `--help` | Shows the help |
| `--version` | Prints the version, alone |

Folders are scanned with their subfolders. Hidden files and folders and symlinks inside them are skipped, and files that are not images are ignored. Three or more spaces in a row in a path, or other blank or invisible characters, are shown as `[…]`, so that they cannot make a name look like another row; `--json` has the exact path. A long name can still go on from the first column of the terminal, where it can look like another row. To tell them apart, look at the start of the row: in the list, on a terminal, the status, "Web page", "Folder not read", "Page not read" or "Image not downloaded" is in bold, and a name never is. Texts are in Italian or English, following `LC_ALL`, `LC_MESSAGES` or `LANG`.

**One file, or the address of one image, named alone,** is shown in detail: what IPTC and C2PA each declare, the signal that decided the status, the other AI markers and information found, the state of the signature, and the metadata that could not be read and was skipped. A folder or a web page always gives the list and the counts, even when it holds one image. Long values from the file are split over more lines, each further in than the first, except the address of Content Credentials kept online: `--json` has them all whole.

**The counts** are by status, by provenance metadata (IPTC, C2PA, both or neither) and by AI tool mentioned. Metadata that is there does not declare AI by itself, an image not read in full, or whose IPTC Digital Source Type, or the XMP that may hold it, could not be read, is not counted under "neither", and a name does not prove that a tool was used. At most ten tools are listed, those mentioned in most images first and equal ones by name.

The tool never opens an address written in a file. When a file only has the address of Content Credentials kept online, it says so and shows the address, but does not read them: they may say more. In a scan of many files these images are listed too, whatever their status, with a line under the name; they do not change the exit code. Check them with a tool that reads Content Credentials online.

### Web pages and images on the web

```sh
imprinta scan https://example.com/article              # the images of a page
imprinta scan https://example.com/photo.jpg            # one image, in detail
imprinta scan https://example.com/article photos       # in the list, with a folder
```

**The command uses the network only if you write an address, and only for that address, the images of the page when it is one, and the addresses these redirect to.** With files and folders alone it makes no request. An address starts with `http://` or `https://`: `example.com/photo.jpg` alone is the name of a file. What the site answers tells a page from an image.

- **Of a page, the images its HTML shows:** those of `<img>` and `<picture>`, also when they wait to be loaded (`data-src`, `data-srcset`) or are inside `<noscript>`. Of the versions of an image the page declares, the largest is read; those in the `<source>` of a `<picture>` count only when its `<img>` names no file. When an image has both `data-src` and `src`, only the first is read. The same address is read once, under the first page where it appears.
- **Some images may be missing,** and the Report always says so. The tool runs no JavaScript, follows no links, and leaves out backgrounds, site icons and previews for social networks. Images written inside the page itself (`data:`) are counted, not scanned. A page where no image is found gives exit code 1.
- **What is read is a served copy,** the file the site sends to its visitors. It may have lost the metadata of the original, so "No marker found" says even less in it, and the Report says so: the original is the file to check.
- **What the site gets:** a request that says it comes from `imprinta` and its version, with no cookies and no login, and without saying which page you come from. An address with a user name or a password is a usage error. A refusal is reported, and an invalid certificate is refused.
- **Addresses can hold access codes,** as in `photo.jpg?token=…`. The Report, the CSV and the JSON show the whole address, without what follows `#`: check it before you share them. The shell may also keep it in its history.
- **Limits:** 10 MB, 1,000 images and 50,000 addresses looked at for a page, 50 MB for an image, 30 seconds for an answer, 2 minutes for a download, 5 redirects. When a site gives no answer at all for three images of a page in a row, it is not asked for the others of that page, and the next page starts again. A site that answers with a redirect, or whose download breaks off, has answered. After 30 minutes, the images left in a page are not requested either. The Report says so when a limit is met. Images are downloaded one at a time, into memory: nothing is written to disk, unless you ask to [check the signatures](#checking-the-signatures).
- **Private addresses,** such as those of your computer and your home network, are reached only when you write them: an IP address such as `http://192.168.1.10/`, or a name that can only be local (`localhost`, one without dots, or one that ends in `.localhost`, `.local`, `.test`, `.internal` or `.home.arpa`). From there a redirect, or an image of the page, can go to the same host, on any port, or to public ones. Any other name that leads to a private address is refused, and so is a public site that leads to one, with a redirect or an image.
- **What cannot be downloaded** is listed as "Page not read" or "Image not downloaded", with the reason. When the site does not say which of the two an address is, its name does: it is an image if it ends like one, as in `.jpg`. What was not downloaded has no status and is not counted, since nothing was read; the rest goes on, and the exit code is 1.

An address in quotes is safer: the shell gives `&` and `?` a meaning of their own.

### Checking the signatures

```sh
imprinta scan --verify-signatures photos
imprinta scan --verify-signatures --c2patool ~/tools/c2patool photo.jpg
```

Content Credentials (C2PA) are signed. By default the command does not check the signature. With `--verify-signatures` it asks [`c2patool`](https://github.com/contentauth/c2patool), the open-source program of the Content Authenticity Initiative, which you install yourself: `brew install c2patool` on a Mac, or the file for your system from its [releases](https://github.com/contentauth/c2patool/releases). It must be version 0.26.6 or later; the one tested is 0.29.1, on macOS and Linux and not on Windows. If it is missing, does not work or does not read the settings the command gives it, or if nothing can be written in the temporary folder, that is a usage error, and nothing is scanned or requested.

| Signature | What it means | Effect on the status |
| --- | --- | --- |
| Valid, issuer not verified | The file does not appear changed since it was signed. Who signed it is not confirmed, since the tool has no list of trusted issuers: so it never says just "Valid". It does not mean that the content is true | None |
| Invalid: the file changed after it was signed | The content, or a part of the Content Credentials, is not what was signed | What the Content Credentials say does not count. If nothing else declares AI, the status is "Needs review", also for an image that never spoke of AI |
| Invalid: the certificate has expired | The file does not appear changed, but the certificate has expired and the date of the signature is not confirmed. The file may well have a time stamp: the tool has no list of the authorities that give them. `c2patool` says the same of a certificate that is not valid yet, as when the clock of the computer is wrong | The same |
| Invalid: another problem | Anything else, such as a signature that does not match | The same |
| Not verified | There was no way to check: `c2patool` gave an error, took more than 10 seconds or gave an answer that cannot be used, or the file changed in the meantime | None. The Report says how many there are, and the exit code is 1 |

- **An ingredient,** an image this one was made from, can fail the check while the file itself passes it. The Report says so, and AI signals from ingredients then give "Needs review" at most.
- **What is checked:** only images with Content Credentials inside the file. Those kept online are never opened. `c2patool` sets the state of the signature and nothing else: the tool reads the markers itself, as always.
- **In the list** there is a line under each image whose signature is invalid or could not be checked, or with an ingredient that failed, whatever its status. At the end come the counts and the version of `c2patool`.
- **The network:** `c2patool` is configured not to use it, with settings that turn off every request, and gets none of your environment variables. Before the scan the command makes sure that `c2patool` reads those settings, with a tiny image of its own. A `c2patool` in a container or a sandbox may not see them: it is refused. If the settings disappear or change during a check, that signature counts as not checked.
- **Where it is looked for:** in the folders of `PATH` that are written in full. Empty and relative entries are skipped, so a program that came with the images, in the current folder, is not started. `--c2patool` takes any path you write. On Windows it must be an `.exe`.
- **On the disk:** `c2patool` reads your files where they are. An image from the web is written to a private temporary folder, which only you can open, and deleted right after its check, also on Ctrl-C. Only a crash, a forced stop or a power cut can leave that folder behind (`imprinta-…`, in the temporary folder of the system).
- **The web page does not check signatures,** so for the same file it can give another status than the command with this option.

### CSV and JSON

`--csv` and `--json` print every image, also those with no marker and those in error; `--all` adds nothing to them, and they cannot be used together. Folders and pages that could not be read, images that could not be downloaded, what may be missing from a page and a Report cut short by Ctrl-C are told on standard error. The exit codes are the same.

- **`--csv`** is for a spreadsheet, in Italian or English. Its columns are file (the path from the current folder, or the address), status, status code, error, IPTC, C2PA, signature, AI tool, deciding signal, confidence and Rules version. "None found" is said only of a file read in full, otherwise "Not known", which IPTC also says when its Digital Source Type, or the XMP that may hold it, could not be read, and neither means "not AI". It holds no text read from the files and no address of a remote manifest, and a file name cannot run as a formula.
- **`--json`** is for a script, and is the same in every language:

  ```json
  {
    "detector_version": "1.7.0",
    "rules_version": "1.2",
    "files": [{ "path": "photos/a.jpg", "page": null, "status": "generated", "signals": [] }],
    "unreadable_folders": [],
    "images_not_downloaded": [
      { "path": "https://example.com/b.jpg", "page": "https://example.com/article", "reason": "not_found", "http_status": 404 }
    ],
    "pages": [
      { "path": "https://example.com/article", "images_found": 1, "more_images": false, "embedded_images": 0, "unusable_addresses": 0 }
    ],
    "pages_not_read": [{ "path": "https://example.com/old", "reason": "not_found", "http_status": 404 }],
    "partial": false
  }
  ```

  With `--verify-signatures` there are two more keys: `c2patool_version`, and in each file `invalid_reason`, which is `changed`, `expired` or `other` when `signature_state` is `invalid`, otherwise `null`. A file whose signature could not be checked has `signature_state` `not_verified` and `c2pa.presence` `embedded`; how many they are is told on standard error.

  Each file has its path, as it was named (with a symlink before `..`, the path of the real folder instead; for an image on the web, its address in standard form, without what follows `#`), `page`, the address of the web page it is in, or `null`, and all the keys of the [corpus result format](https://github.com/Toms15/imprinta-ai-image-provenance/blob/main/tests/corpus/README.md#expected-result) except `file`, `description` and `assume` (the example leaves most of them out); `ai_tools` and `skipped_text` are always there, even empty. `partial` is `true` after Ctrl-C. In `pages`, `images_found` counts the images with an address, also those already listed under another page; `more_images` is `true` when the page has more than the tool reads; `embedded_images` are those written inside the page, placeholders included, and `unusable_addresses` those whose address the tool does not open, such as one with a password. In `images_not_downloaded` and `pages_not_read`, `http_status` is the code of the site's answer when that is the reason, otherwise `null`, and `reason` is one of `not_found`, `refused`, `other_answer`, `web_page`, `not_an_image`, `no_answer`, `too_slow`, `too_large`, `too_many_redirects`, `bad_redirect`, `private_address`, `certificate_expired`, `certificate_other_site`, `certificate`, `host_not_found`, `connection`, `bad_answer`, `site_given_up` and `page_too_slow`. The JSON never holds a prompt or other free text, but it does hold short values the file declares, such as the software name and the address of a remote manifest: treat them as untrusted.

### Exit codes of `scan`

| Exit code | Meaning |
| --- | --- |
| 0 | No image is generated, edited, to review or in error, or `--help` or `--version` was asked for. It never means "no AI": unsupported images were not read, and they do not change the code |
| 1 | At least one is, or a folder or a page could not be read, or an image could not be downloaded, or a page has no images, more than the tool reads, or some whose address it does not open, or a signature could not be checked with `--verify-signatures` |
| 2 | Usage error, such as a path that does not exist, an address that is mistyped or has a password, or `--verify-signatures` without a `c2patool` that works: nothing was scanned or requested |
| 130 | Interrupted with Ctrl-C, after a partial Report |

### Writing a marker

```sh
imprinta mark --origin generated photo.jpg              # writes photo-ai.jpg
imprinta mark --origin edited --ai-system "DALL-E" a.jpg b.png
imprinta mark --origin generated --in-place photo.jpg   # changes photo.jpg itself
```

| Option | What it does |
| --- | --- |
| `--origin generated` or `--origin edited` | What you declare: made with AI, or edited with AI. Required |
| `--ai-system <name>` | Also writes the name of the AI system used, at most 200 bytes. For a name that starts with a dash: `--ai-system=-name` |
| `--in-place` | Changes the files themselves, without a backup, instead of making copies |

It writes the IPTC Digital Source Type, and the AI system if you name it, in the XMP metadata, where other tools can read them. This records what you declare: the tool does not check it. Name the images one by one, since each marking is a declaration about that image: a folder is a usage error, and so is an address: download the image first.

- **It only adds.** The picture and all other metadata stay as they are, and a value already in the file is never replaced. If the file already carries what you declare, nothing is written, and that is a success.
- **It refuses, and says why,** a file with C2PA (Content Credentials), embedded or online, because writing would invalidate its signature; one already detected as generated or edited, even when only the name of the AI system is missing; one that carries a different value; one that has the field already, but blank, and either more than once or in a form that cannot be filled in; one whose XMP declares a text encoding other than UTF-8; a JPEG that holds other pictures, with their index before the XMP metadata, since they could no longer be found; and one that is damaged, too large or ambiguous. The other files go on.
- **The copy** goes beside the file, with the suffix `-ai`. A file that already has that name is never overwritten.
- **With `--in-place`** the file is replaced in one step by a new one with the same permissions and owner. A symlink stays, and the file it points to changes. A second name of the same file (a hard link) keeps the old content, and what the system keeps beside the file, such as Finder tags, access lists and the creation date, is not carried over.
- **Whatever goes wrong, the source stays as it was.** The result is written to a temporary file, `.imprinta-….tmp`, in the same folder, and read back before it takes its name. Only a crash or a power cut can leave that file behind.

Exit codes: 0 when every file was marked or already carried the values, 1 when at least one was refused, 2 for a usage error, with nothing written. When it is interrupted, 130 with Ctrl-C, the files listed until then stay marked.

## The web page

Open <https://toms15.github.io/imprinta-tool/> in Safari 16.4, Chrome 111 or Firefox 128, or later. Choose a folder or files, or drop them on the page: it gives the same results as the command, in Italian or English, arranged around what needs a look. It does not take addresses: for the images of a web page [use the command](#web-pages-and-images-on-the-web). Nothing about your files is saved, so closing the tab loses the result.

- **An address for each language:** <https://toms15.github.io/imprinta-tool/> is in English and <https://toms15.github.io/imprinta-tool/it/> in Italian. A browser in Italian goes from the first to the second by itself. The button at the top right changes language, and the choice is remembered and wins over the browser's language.
- **A menu at the top,** always in sight, except in very low windows, such as a phone on its side: "Scan", "Declare AI" (one image at a time, without a scan) and "How it works" (what is read, what the tool cannot tell, what declaring AI writes, and how to use the command). Each has its own address, `#scan`, `#declare` and `#how`, and Back and Forward go through them; Back also closes the details of an image. Changing section or language loses nothing, and a scan goes on in the background: a notice says when it ends. The address never says anything about your files.
- **A Report in three parts,** each image in one place only: "To look at" (to review, in error, with Content Credentials only online, or with metadata read only in part), "AI already declared" (generated or edited, by the AI tools named) and "The rest" (no marker found, which does not mean "not AI", and unsupported formats). The three numbers at the top lead to them. Their groups open and close, and say what they mean and what to do.
- **Thumbnails:** each row shows the image, drawn by the browser on your device, only to help you recognise it. The status comes from the metadata: the tool does not look at what the image shows. In place of the picture there is an icon with the format when the file is not supported or was not read in full, is an animated AVIF or a HEIC sequence, is very large (over 50 megapixels or 100 MB) or very long and narrow, or when the browser cannot show it, such as HEIC outside Safari.
- **Figures and filters:** "Figures for all the images" opens the counts by status, provenance metadata and AI tool, for the whole Report. Every figure is a filter, and they work together with each other and with the search by name or folder.
- **Details:** choose an image to see why it has its status, in the same words as `imprinta scan photo.jpg`. The left and right arrow keys go through its group.
- **Declare the use of AI:** in the details of a JPEG, PNG or WebP not already detected as generated or edited, say whether it was made or edited with AI and, if you want, with which AI system. You download a marked copy, with the suffix `-ai` (in its name, characters that some browsers do not keep, such as `?` or `:`, become `_`); the file you chose stays as it is. The rules and the refusals are those of [`imprinta mark`](#writing-a-marker), for one image at a time. When an image cannot be marked whatever you declare, as with C2PA, the details say why in place of the form. The browser saves the copy, and decides what to do when its name is taken. If the image has changed since the scan, scan it again first.
- **Declare one image without a scan:** the section "Declare AI" does the same, with the same rules, in three steps: the image, the declaration, the copy. Choose the image or drop it there. More than one file, or a folder, changes nothing, and another image takes the place of the one before and clears what you entered. A scan can go on meanwhile: neither touches the other.
- **CSV:** the same as `imprinta scan --csv`, always with every image, whatever the filters: it is also the way to sort them. A chosen or dropped folder gives the paths the command gives when run from the folder that holds it; files chosen or dropped one by one have their name only. After a cancelled scan the file is named `imprinta-report-partial.csv` (`imprinta-report-parziale.csv` in Italian), since nothing inside it says that it is partial.
- **Theme:** the button to the left of the language opens a menu: System (light or dark, as your device), Light or Dark. Changing it loses nothing. The browser remembers Light or Dark on your device, in the `localStorage` of the site, under `imprinta-theme`. With System nothing is stored. The language, if you change it, is kept in the same way, under `imprinta-language`. The page stores nothing else, and nothing about your files. If the browser blocks the storage, the choices hold until you close or reload the page.

The files are read in the browser and never leave the computer: once loaded, the page makes no network request. As a second safeguard, a rule written in the page, its Content Security Policy, tells the browser to block the usual ways of sending data out: background requests, forms, embedded pages and images from the web. That rule has limits. It does not block opening another address, direct connections to other computers (WebRTC), connecting to a site in advance (`preconnect`, in some browsers) or loading scripts and styles from the page's own site. The page's code does none of these once loaded.

Its links to other pages open in a new tab, and only when you choose them: the third-party licences, on the same site, and this project on GitHub and npm. Those two see the visit as any site does, but the page does not tell them where you come from. The link to the other language is the exception: if you choose it before the page's code runs, or without JavaScript, it opens that page in the same tab; after that it loads nothing. The page is hosted by GitHub Pages, which sees the visits as any host does, but never your files.

## Development

You need Node 24 LTS, 24.15 or later (`.nvmrc`).

```sh
git clone --recurse-submodules https://github.com/Toms15/imprinta-tool.git
cd imprinta-tool
npm ci
npm run check
```

`npm run check` runs the typecheck, Vitest, the Playwright test of the built page and the build of the command side by side, as CI does; the first time, it downloads the Chromium that Playwright drives. `npm run build` builds the command and the page; `npm exec -w packages/web -- vite preview` then prints an address that shows the page. In a clone or worktree without the submodule, run `git submodule update --init` first. In one made before the plugin's repo changed its name, run `git submodule sync` to take the new address.

| Folder | Contents |
| --- | --- |
| `packages/core` | The detector: bytes in, Detection result out. Marker writing: an image in, the marked one out |
| `packages/report` | The Report's counts, groups, image details, texts and CSV, shared by the command and the page |
| `packages/cli` | The `imprinta` command and npm package |
| `packages/web` | The static web page |
| `vendor/ai-media-inspector` | The plugin repo, a git submodule used only for its fixture corpus. The folder keeps the plugin's former name |

To update the submodule: `git -C vendor/ai-media-inspector fetch && git -C vendor/ai-media-inspector checkout <commit>`, then commit `vendor/ai-media-inspector`.

The build stops when a library in it is missing from `THIRD-PARTY-NOTICES.txt`, or is there with another version or licence. How to publish a version: [docs/releasing.md](https://github.com/Toms15/imprinta-tool/blob/main/docs/releasing.md). How to update the dependencies: [docs/dependencies.md](https://github.com/Toms15/imprinta-tool/blob/main/docs/dependencies.md). How to report a security flaw in private: [SECURITY.md](https://github.com/Toms15/imprinta-tool/blob/main/SECURITY.md).

## Licence

[MIT](https://github.com/Toms15/imprinta-tool/blob/main/LICENSE). The command and the page contain libraries and data by others: see [THIRD-PARTY-NOTICES.txt](https://github.com/Toms15/imprinta-tool/blob/main/THIRD-PARTY-NOTICES.txt). The submodule keeps its own licence and is never part of a published package.
