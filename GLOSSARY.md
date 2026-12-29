# Imprinta – AI Image Provenance, the command and the web page

A command-line tool and a web page that look for AI-generation markers in image files on the user's own computer, without WordPress.

The detection vocabulary (Marker, Signal, Detected status, Detection result, Rules version and so on) is defined in the plugin's `GLOSSARY.md`, in `Toms15/imprinta-ai-image-provenance`, and means the same here. This file holds only what the tool adds, changes or leaves out.

## Language

**Scan**:
One run over what a person points the tool at, giving one Detection result per image: files and folders and, in the command, web pages and images named by their address. It never follows the links of a page. Nothing is kept once it ends, except a report the person saves.
_Avoid_: Library scan (the plugin's batched, resumable run), Analysis (the plugin's stored one), crawl

**Report**:
What a Scan shows or exports: the counts, the AI tools named, and the Detection result of each image.
_Avoid_: Verdict, certificate

**Served copy**:
The image file a website sends to who visits it. It may have lost the metadata of the original, so "No marker found" in one says even less than in the original, which is the file to check.
_Avoid_: Original, download, cached image

**Marker writing**:
Adding an IPTC Digital Source Type (`generated` or `edited`), and optionally the AI system used, to a JPEG, PNG or WebP a person has named. It only adds: it never replaces or removes a value, and never writes to a file with C2PA. It records what that person declares, not something the tool found.
_Avoid_: Tagging, stamping, certifying

**Declaration**:
What a person says of one image in Marker writing: its origin (`generated` or `edited`) and, if they want, the AI system used. The tool records it and never checks it. What a file already says in its metadata is not one, even when it says that AI was used: that is a Marker.
_Avoid_: Verification, confirmation, certificate

**Marked copy**:
A new image file made from the source file by Marker writing, which leaves the source as it was. Unlike the plugin's, it is a plain file, not an attachment.
_Avoid_: Duplicate, clone

## Left out

These plugin terms have no meaning here, because the tool stores nothing about images, has no users and publishes no images:

- **Manual choice** and **Effective status**: the tool shows the Detected status alone. It can never say `not_ai`.
- **Label** and **Status icon**: there is no site to show them on.
- **Library scan**, **Analysis**, **Stale analysis**, **Earlier-rules analysis** and **Provisional analysis**: no result is stored, so none goes stale. The status `not_scanned` does not occur.
- **Original file**, **Rewritten file** and **Replacement**: the tool reads the file it is given and knows no earlier version of it.
- **Write record**: Marker writing leaves no trace besides the written file.
