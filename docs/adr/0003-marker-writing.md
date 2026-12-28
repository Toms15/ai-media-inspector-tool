# The tool may add a Digital Source Type, to a copy by default and only to files named one by one

Status: accepted (grilling of 2026-12-22), implemented for the command in #33 and for the web page in #34. Meant for version 1.1.0, which was released without it. WebP added in #33, as in the plugin (plugin ADR 0018, its #151)

A person who knows that an image was made or edited with AI, when the file does not say so, needs to record it in the file. The plugin does this (plugin ADR 0018), and the owner wants it here too. So the tool is not read-only, and must not be described as such; what stays true is that files never leave the computer. It ships after the first, read-only release, so that every written file can be checked with a detector already proven on the corpus.

**The plugin's rules hold.** JPEG, PNG and WebP only; `generated` or `edited` only, plus an optional AI system name; it only adds. A file with an embedded C2PA manifest or a Remote manifest reference is refused, and so is a different value already present. The Detected status must be neither `generated` nor `edited`, with one exception: when the file already carries exactly the values asked for, there is nothing to write and that is a success.

**Every place in a PNG** (#64, as in the plugin, its #170). ImageMagick keeps XMP in a `Raw profile type xmp` chunk and copies simple properties to chunks of their own. So in a PNG a value counts wherever the detector reads a Digital Source Type or an AI System Used: also in that profile, in a packet under `XML:com.adobe.xmp` in a `tEXt` or `zTXt` chunk, and in the `Iptc4xmpExt:DigitalSourceType` and `Iptc4xmpExt:AISystemUsed` chunks. Only a value missing from all of them is added, to the `iTXt` packet, and no other chunk changes. If one of these places is damaged or over the plugin's limits, the file is refused, because what it declares cannot be known. One limit: when ImageMagick converts a marked PNG that also has its own XMP profile, it keeps the profile and drops the `iTXt` packet, so the added value is lost.

**A copy by default.** The Marked copy takes the suffix `-ai` (`photo-ai.jpg`). If that name is taken, the CLI refuses, so that running a command twice does not pile up copies. Only the CLI can change the source file, with `--in-place`, through a temporary file and a rename and without a backup. Either way the file written is read back by the detector before it takes its name. The web page only offers the copy as a download, because writing to local files is not available in every browser.

**Files named one by one.** Each marking is a person's declaration about an image. The CLI takes file names, never a folder, and requires the origin; the web page marks one image at a time, from its details or, since 2026-12-28 (#124), from a section of its own. A person who already knows what to declare had to scan the image and find it in the Report first. One image at a time still holds there: more than one file, or a folder, is refused, and what was entered for an image is cleared with it.

**The same rules as the plugin, not the same bytes.** The corpus covers reading only, and two languages will not produce identical XML. The tool's own tests check that the written file is read back with the expected status, that everything else in it is unchanged, and that a refusal changes nothing. The new XMP text is inserted into the existing packet instead of rebuilding it, which needs no DOM library (ADR 0001).

## Considered options

- **A read-only tool**: simpler to explain and unable to damage a file, but it leaves people outside WordPress with no way to record what they know.
- **Marking a whole folder**: faster, but one wrong command would make a false declaration about every image in it.
