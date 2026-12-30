# The command uses the network only for an address the person writes

Status: accepted (grilling of 2026-12-29)

Until 1.3.0 the tool made no network request at all. To check the images of a published page, `imprinta scan` now also takes `http://` and `https://` addresses, of a page or of an image. With files and folders alone it still makes no request, and the web page never makes one after it has loaded.

**What it may request.** The address named, and, when that is a page, the images the page shows. It does not follow links and does not run JavaScript. It never requests anything named in the metadata of an image: the address of a remote manifest stays text. It sends no credentials and no cookies, and gives its own name as the user agent. Nothing it downloads is written to disk, except as amended below.

**Private addresses.** A hostile page could name an address inside the person's network. So a private or local address is reached only when the person wrote it, to try a site before it is published. A page named that way may load images from its own host, on any port, and from public addresses. A public page never leads to a private address, either with an image or with a redirect. What counts is the address actually connected to, not only the name, since a name can lead to a private address or change between the check and the request. "Wrote it" means an IP address, or a name that can only be local, such as `localhost` or one that ends in `.test`: whoever owns any other name can make it lead inside the person's network, so writing that name is not writing a private address, and it is refused. This leaves out test sites on a company network or VPN, and can be loosened later without breaking anything, while the opposite could not.

**HTML is read with a general-purpose parser**, a small dependency of the command and not of the core, so ADR 0001 holds. Our own would be weaker in front of broken or hostile pages. The clean room rule is about image metadata and C2PA, and HTML is neither.

## Considered and rejected

- **A headless browser,** which would also find the images added by JavaScript: heavy, and it would run the code of pages nobody has checked. The Report says instead that some images may be missing, and a page where none is found does not exit with 0.
- **Guessing the address of the original,** as by taking `-300x200` off its name: the page does not give it, so the tool would request what nobody named.
- **The same in the web page:** browsers do not let a page read files from other sites without their consent, and it would break its promise to make no request.

**Amendment: checking the signatures (#11).** With `--verify-signatures`, and only then, an image from the web that has an embedded C2PA store is written to a private temporary folder for its check, and deleted right after (ADR 0007). `c2patool` is configured not to use the network, so what the command may request does not change.
