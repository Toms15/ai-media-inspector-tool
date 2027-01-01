# Changelog

What changes for the people who use the `imprinta` command or [the web page](https://toms15.github.io/imprinta-tool/), newest version first. How the tool works, and what it cannot tell, is in the [README](https://github.com/Toms15/imprinta-tool/blob/main/README.md).

Changes to paths, JSON, CSV, exit codes or texts are under **Can affect your scripts**.

## Unreleased

Not on npm or on the web page yet.

### Added

- **The web page has an address for each language,** the main one in English and `/it/` in Italian. A browser in Italian goes from the first to the second by itself, unless you chose English with the button: the page now remembers that choice, as it does the theme. Changing language still loses nothing. ([#151](https://github.com/Toms15/imprinta-tool/pull/151))
- **The web page can be read before its code runs, and without JavaScript:** what it does and "How it works" are in the HTML. Search engines find a description of it, and a link to it that is shared has a preview. Two titles in "How it works" are clearer. ([#151](https://github.com/Toms15/imprinta-tool/pull/151))

### Can affect your scripts

- **The details of an image say how to check its signature.** When `imprinta scan` reads one image with Content Credentials (C2PA) without `--verify-signatures`, the text under "Not verified" now says that the signature was not checked, and to add that option to check it. The status, the JSON, the CSV and the exit codes do not change, and neither does the web page. ([#150](https://github.com/Toms15/imprinta-tool/pull/150))

## 1.6.0 (2026-12-30)

Only the `imprinta` command changes. The web page does the same as in 1.5.0.

### Can affect your scripts

- **The help and the usage message** have new text, for the two new options. Without them everything else is as before. With `--verify-signatures` the JSON has two new keys, `c2patool_version` and, for each file, `invalid_reason`; the CSV has the same columns. ([#144](https://github.com/Toms15/imprinta-tool/pull/144))

### Added

- **`imprinta scan --verify-signatures` checks the signatures of Content Credentials (C2PA)** with [`c2patool`](https://github.com/contentauth/c2patool), a separate program that you install, version 0.26.6 or later; `--c2patool <path>` says where it is. The Report says whether each signature is valid, without confirming who signed, and, if it is not, why: the file changed after it was signed, the certificate has expired and the date of the signature is not confirmed, or another problem. What an invalid signature covers no longer counts, so the image can become "Needs review". A valid signature means that the file does not appear changed since it was signed, not that its content is true. ([#144](https://github.com/Toms15/imprinta-tool/pull/144))
  - **Exit code 1** also when a signature could not be checked, and 2 when `c2patool` is missing, does not work or does not read the settings that keep it off the network, or when nothing can be written in the temporary folder.
  - **The web page does not check signatures,** so it can give another status for the same file. The [README](https://github.com/Toms15/imprinta-tool/blob/main/README.md#checking-the-signatures) has the details.

## 1.5.0 (2026-12-29)

Only the web page changes. The `imprinta` command does the same as in 1.4.0.

### Added

- **The web page opens with what the tool does,** and says how to check the images of a web page, which it cannot do itself: the command to use, with a button to copy it. It also leads to "Declare AI", and ends with the version, which is next to the title everywhere else. Choosing a folder or files and dropping them work as before, and the opening goes away with the first scan. "How it works" has a new part, "From the terminal", and the page links to GitHub and npm. ([#141](https://github.com/Toms15/imprinta-tool/pull/141))

## 1.4.0 (2026-12-29)

### Can affect your scripts

- **The JSON has new keys:** `page` for each file, `null` when it is not in a web page, and `images_not_downloaded`, `pages` and `pages_not_read`, empty when you name no address. The others do not change. ([#135](https://github.com/Toms15/imprinta-tool/pull/135), [#138](https://github.com/Toms15/imprinta-tool/pull/138))
- **What starts with `http://` or `https://`** is now an address, and no longer the path of a file: `imprinta scan` requests it, and `imprinta mark` refuses it as a usage error. If you have a folder named `http:`, write `./http:/…`. ([#135](https://github.com/Toms15/imprinta-tool/pull/135))
- **The help and the usage message** have new text, for addresses. The message about an unknown option no longer repeats its value, which could be a password: `--name=…`. For the same reason "Not found" leaves out part of what looks like a mistyped address with a password. ([#135](https://github.com/Toms15/imprinta-tool/pull/135))

### Added

- **`imprinta scan` takes the address of a web page, or of an image on the web,** as in `imprinta scan https://example.com/article`, alone or with other addresses, files and folders. Of a page it reads the images that its HTML shows, and lists them under it. Some may be missing, since it runs no JavaScript, and the Report says so. The command uses the network only if you write an address, and only for that address, the images of the page and the addresses these redirect to. What it reads is the copy the site sends, which may have lost the metadata of the original: the Report says so too. ([#135](https://github.com/Toms15/imprinta-tool/pull/135), [#138](https://github.com/Toms15/imprinta-tool/pull/138))
  - **Exit code 1** also when a page or an image cannot be read, which is listed with the reason, and when a page has no images, or some that the command leaves out because they are too many or it does not open their address.
  - **Limits:** 10 MB and 1,000 images for a page, 50 MB for an image, and a time for each answer and download. The [README](https://github.com/Toms15/imprinta-tool/blob/main/README.md#web-pages-and-images-on-the-web) has the details.
  - **Private addresses,** such as those of your computer or your home network, are requested only if you write them, as an IP address or a local name such as `localhost`. A public site cannot lead there.

## 1.3.0 (2026-12-28)

### Added

- **The version on the web page,** next to the title. ([#121](https://github.com/Toms15/imprinta-tool/pull/121))
- **A menu on the web page,** in a header that stays at the top: "Scan", "Declare AI" and "How it works", each with its own address. Changing section loses nothing, and if a scan ends while you are in another one, a notice says so. Files dropped on "How it works" are scanned too. ([#125](https://github.com/Toms15/imprinta-tool/pull/125))
- **"Declare AI" on the web page,** a section to declare that one image was generated or edited with AI, without a scan: choose or drop the image, say what you declare, download the marked copy. You can still do it from the details of an image, with the same rules. ([#126](https://github.com/Toms15/imprinta-tool/pull/126))
- **A choice of theme on the web page:** System, Light or Dark. The browser remembers Light or Dark on your device; it is the only thing the page stores, and it says nothing about your files. ([#127](https://github.com/Toms15/imprinta-tool/pull/127))

### Changed

- **On the web page, the details of an image say at once when it cannot be marked** whatever you declare, as with C2PA (Content Credentials), and why. Before, they said so only after you filled in the form. ([#122](https://github.com/Toms15/imprinta-tool/pull/122))
- **On the web page, the browser's Back button closes the details of an image** and leaves you at the same place in the Report. ([#125](https://github.com/Toms15/imprinta-tool/pull/125))
- **On the web page, one button changes the language,** in place of the list. It shows the language it changes to, `IT` or `EN`. ([#125](https://github.com/Toms15/imprinta-tool/pull/125))
- **"Declare AI" in the Report of the web page is now "AI already declared"** (in Italian "IA già dichiarata", it was "Dichiarano IA"): "Declare AI" is now the section where you declare it yourself. The command, the JSON and the CSV do not change. ([#125](https://github.com/Toms15/imprinta-tool/pull/125))
- **A new look for the web page,** with the components of [shadcn/ui](https://ui.shadcn.com), from the menu to the Report and the details of an image. Everything you could do before is still there. If your device asks for less motion, the page has no animations. ([#129](https://github.com/Toms15/imprinta-tool/pull/129), [#130](https://github.com/Toms15/imprinta-tool/pull/130))

### Fixed

- **On a narrow phone with very large text,** the web page no longer scrolls sideways, and names, numbers and buttons in the Report are no longer cut. ([#125](https://github.com/Toms15/imprinta-tool/pull/125), [#130](https://github.com/Toms15/imprinta-tool/pull/130))

## 1.2.0 (2026-12-28)

### Can affect your scripts

- **Paths with a symlink before `..`** now show the real folder in the list, the details of one file, the JSON and the CSV: `link/../a.jpg` becomes, for example, `real/a.jpg`. Before, for a file, the list and the JSON showed the path as you named it, and the CSV showed the path of another file. Other paths do not change. For a folder, as in `link/..`, the results and the exit code can change too: see Fixed. ([#108](https://github.com/Toms15/imprinta-tool/pull/108))
- **Exit code 1 instead of 0,** in one rare case: you name a file and then a path that cannot be read, because its `..` comes after a folder you cannot enter, and the two looked like the same file. The second was left out without a word; now it is listed as an error. ([#112](https://github.com/Toms15/imprinta-tool/pull/112))
- **Three or more spaces in a row in a path,** or other blank or invisible characters, are shown as `[…]` in the list, in messages and in a CSV shown in the terminal, so that they cannot make a name look like another row. The JSON, and a CSV saved to a file, keep the exact path. ([#110](https://github.com/Toms15/imprinta-tool/pull/110))
- **The help and the usage message** have new text, for `imprinta mark`. ([#105](https://github.com/Toms15/imprinta-tool/pull/105))
- **The reason why XMP metadata could not be read** can be a different one, on screen and in the `Error` column of the CSV: "The XMP metadata is corrupt" instead of "The metadata is larger than the analysis limit", or the other way round. It happens only when the XMP has several faults or a very long name, and the reason is now the one the WordPress plugin gives, except in rare cases. The status and the JSON do not change. ([#116](https://github.com/Toms15/imprinta-tool/pull/116))

### Added

- **`imprinta mark`** writes in a JPEG, PNG or WebP that it was generated or edited with AI and, if you want, with which AI system. It records what you declare, and does not check it. It makes a copy, such as `photo-ai.jpg`, or changes the file itself with `--in-place`. It only adds: it never replaces a value, and it refuses files with C2PA (Content Credentials). ([#105](https://github.com/Toms15/imprinta-tool/pull/105), [#106](https://github.com/Toms15/imprinta-tool/pull/106))
- **The same on the web page:** from the details of an image you can declare the use of AI and download a marked copy. The file you chose stays as it is. ([#107](https://github.com/Toms15/imprinta-tool/pull/107))
- **Bold on a terminal** for the status, or "Folder not read", at the start of each row of the list, and for the result of each file in `imprinta mark`. A long file name can look like another row, but it is never in bold. Output saved to a file or passed to another program does not change. ([#115](https://github.com/Toms15/imprinta-tool/pull/115))
- **Thumbnails on the web page,** drawn by the browser on your device, only to help you recognise the images. The status still comes from the metadata alone. ([#104](https://github.com/Toms15/imprinta-tool/pull/104))

### Fixed

- **`imprinta scan link/..`,** where `link` is a symlink to a folder, could read files of another folder with the same names, or say that files and subfolders could not be read. It now reads the right ones. ([#108](https://github.com/Toms15/imprinta-tool/pull/108))
- **A path that cannot be read no longer hides another file** named after it in the same `imprinta scan`. Both are listed. ([#112](https://github.com/Toms15/imprinta-tool/pull/112))

## 1.1.0 (2026-12-27)

### Can affect your scripts

These come from Rules version 1.2, which also reports the XMP, EXIF, IPTC and `Software` metadata of a PNG that is skipped because it is damaged (a wrong checksum). Before, only some other damaged texts were reported. Statuses and exit codes do not change. ([#99](https://github.com/Toms15/imprinta-tool/pull/99))

- **Every file:** the Rules version is `1.2` instead of `1.1`, in `rules_version` in the JSON, in the last column of each CSV row, and at the end of the list and of the details.
- **JSON:** `skipped_text` also names the metadata skipped in this way.
- **CSV:** for these PNG files "AI tool" says "Not known" instead of "None found". "IPTC" does too, when the damaged part is the XMP, which may hold the IPTC Digital Source Type.
- **Counts:** images whose IPTC is "Not known" for this reason are no longer counted under "Neither IPTC nor C2PA".
- **Texts:** in the details of one file, of any format, "Text not read" is now "Metadata not read". The note under the counts is longer.

### Changed

- **The results on the web page** are arranged around what needs a look, in three sections: "To look at", "Declare AI" and "The rest". They replace the table. Each group says what it means and what to do. ([#102](https://github.com/Toms15/imprinta-tool/pull/102))
- **On the web page** you can also search by name or folder, use every figure as a filter, and go through the images of a group with the arrow keys. ([#102](https://github.com/Toms15/imprinta-tool/pull/102))

## 1.0.0 (2026-12-27)

The first release. ([#97](https://github.com/Toms15/imprinta-tool/pull/97))

- **`imprinta scan`** finds the AI-generation markers that JPEG, PNG, WebP, AVIF and HEIC files declare in their metadata, in single files or whole folders. "No marker found" does not mean "not AI".
- **The results** are a list with counts, the details of one file, JSON for scripts or CSV for a spreadsheet. Exit codes tell a script whether something needs a look.
- **The web page** does the same in the browser, with nothing to install. The files never leave your computer.
- **In Italian and English.**
