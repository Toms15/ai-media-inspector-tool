# The web page lets the browser decode the images it lists, within limits, to show a thumbnail in each row

Status: accepted (decision of the owner, #101, 2026-12-27)

People know their images by sight more than by name, and a Report asks them to look at some of them. So each row of the page has a small thumbnail: always, and not in the details. Since 2026-12-28 (#124) the section that declares AI shows one too, of the one image chosen there: the same thumbnail, from the same queue and within the same limits.

Until now only our bounded reader touched the bytes of a file, which are hostile input. A thumbnail hands the whole file to the browser's image decoders: native code, much larger than ours, with a history of exploited bugs (libwebp, CVE-2023-4863). It happens as a row comes on screen, without a click on that image. We accept this because a browser decodes untrusted images on every site, in a sandbox and with updates of its own, and because the limits below keep out what we can recognise beforehand.

**What is decoded.** Only a file of a format the core reads (JPEG, PNG, WebP, AVIF, HEIC), told from its bytes, and read without error. Never SVG. Any other file, and one the browser cannot decode, such as a HEIC outside Safari, has a stand-in: an icon and the extension.

**Limits, checked before decoding.** The core reads the dimensions the file declares, with the same bounded reads and caps as the metadata. Not found means no picture. A JPEG is walked up to its first scan, and has none with a second frame header, or with a marker that has no place there: browsers and we could disagree on which bytes come after it. In AVIF and HEIC the boxes are walked and the largest `ispe` counts; a sequence (`moov`) has none, since its frames have their size elsewhere.

- 50 megapixels for a picture, and for all those being decoded, also for a Report that another Scan has replaced: enough for the 48 of many phones. #101 started from 64, and the owner lowered it because some files take far more memory than their pixels suggest (below).
- 3 pictures at once, 100 MB a file, no side over 10 times the other.
- Only rows on screen ask, once they have stayed there 120 ms. The last 200 thumbnails are kept, 48 kB each; the others are closed.

**Pixels are for the eyes only.** The page draws them with `createImageBitmap` on a canvas. It never reads them back, saves them, sends them or uses them for the status, and it says so. The Content Security Policy does not change: `img-src` has no `blob:`.

## What is not covered

- **Bugs in the browser's decoders.** The limits do not stop a small, well-formed-looking file made to exploit one. The guards are the browser's sandbox and its updates; the policy and the canvas do not help.
- **A file that lies about its size.** The limits are only as good as our agreement with each browser on where the size is. We tried to break it in Chromium, Firefox and WebKit, and what we did not think of can still get through:
  - *AVIF and HEIC: they can lie.* The size is also in the AV1 or HEVC data, which we do not read. Of two files that declared 100 × 100 over 1600 × 1200, Chromium and WebKit decoded the AVIF, and WebKit the HEIC. Here the limit guards against accidents, not against an attacker.
  - *JPEG: no file tried still does.* The first version could be fooled, in all three browsers, by a frame header hidden behind a marker that we passed over and they did not. Some 1,080 crafted files now give no picture, or no larger one than we read: every marker before the frame, two frames, a frame hidden in a valid segment, fill bytes, a height given later (`DNL`), a second frame or a whole second image after the first scan.
  - *PNG and WebP: no file tried does.* Two `IHDR`, an APNG frame larger than the image, a WebP canvas smaller than its frame, two canvases, an animation frame larger than the canvas.
- **Memory that depends on more than the pixels.** 50 megapixels are 200 MB at 4 bytes each, but a decoder may need more. Highest rise measured on a Mac with pictures of exactly 50 megapixels, three runs each in Chromium, Firefox and WebKit: 51 to 402 MB for a plain PNG, 355 to 492 MB for a progressive JPEG, and 193 (Firefox) to 908 MB (WebKit) for a PNG with 16 bits a channel, a file of 0.4 MB. A decoder may also hold the whole file, so three files of up to 100 MB can add up to 300 MB to the pixels. A phone may need lower limits.
- **A decode that never ends.** It cannot be cancelled, and another Scan does not free it: it holds one of the three places, and its pixels, until the tab is closed. One large picture can be enough to stop every other thumbnail: those that wait for its pixels hold the other two places, and then even a small one has none. The rest of the page still works.

The page also holds on to the files for as long as the Report; before, it let them go after the Scan.

## Considered options

- **No pictures**: the smallest attack surface, but a list of names like `IMG_4031.jpg` is hard to work with.
- **Only on request, or in the details**: fewer files decoded, but it does not help to find an image in the list.
- **`<img>` with `blob:` addresses**: simpler, but it needs a looser policy and gives no say on size before decoding.
- **Our own decoders**, or a library's in WebAssembly: memory-safe, but large, slow and against the clean room rule or the few dependencies we want.
