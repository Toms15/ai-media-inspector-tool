import { Tokenizer, TokenizerMode, type Token, type TokenHandler } from 'parse5';
import { hasCredentials, isAddress } from './addresses.ts';
import { candidatesOf } from './srcset.ts';

/*
 * The images a web page shows, from its HTML alone (ADR 0005). The page is
 * hostile: it is read tag by tag, in a time that grows with its length and not
 * with how it nests, and nothing of it is kept but addresses. No script is run
 * and nothing is loaded.
 */

/** Most images of one page. */
const MAX_IMAGES = 1_000;
/** Longest address asked for, in characters: servers refuse longer ones, and a page could fill the memory with them. */
const MAX_ADDRESS_LENGTH = 8_192;
/** Most addresses looked at in one page, those that turn out to be the same included: a hostile one can hold a million. */
const MAX_LOOKED_AT = 50_000;

export interface PageImages {
  /** Each once, in the order of the page, in standard form and without fragment. */
  readonly addresses: readonly string[];
  /** Whether the page has more than this tool looks at. */
  readonly hasMore: boolean;
  /** The images written inside the page, as `data:`, and no address beside them: many are only placeholders. */
  readonly embedded: number;
  /** The images whose only address is not one this tool opens: with a password, too long, or of another kind. */
  readonly unusable: number;
}

/** What one attribute, or more, say of an image. */
type Source = { readonly address: string } | 'embedded' | 'unusable' | null;

/** The elements whose content is text up to their own end tag. Without JavaScript `<noscript>` is not one. */
const TEXT_ELEMENTS: ReadonlyMap<string, Tokenizer['state']> = new Map([
  ['title', TokenizerMode.RCDATA],
  ['textarea', TokenizerMode.RCDATA],
  ['script', TokenizerMode.SCRIPT_DATA],
  ...['style', 'iframe', 'xmp', 'noembed', 'noframes'].map((name) => [name, TokenizerMode.RAWTEXT] as const),
  ['plaintext', TokenizerMode.PLAINTEXT],
]);

/** Finds the images of the page at `address`, where it was after the redirects. */
export function findImages(html: string, address: string): PageImages {
  const found = new Set<string>();
  let lookedAt = 0;
  let hasMore = false;
  let embedded = 0;
  let unusable = 0;
  let base: string | null = null;
  /** What the first alternative of the open `<picture>` that names a file says, null outside one. */
  let picture: { source: Source } | null = null;
  /** How many `<template>` are open: what is in one is not shown, unless a script takes it. */
  let templates = 0;

  const resolve = (text: string): Source => {
    const written = text.trim();
    // `#` and `about:blank` are placeholders.
    if (written === '' || written.startsWith('#') || /^about:/i.test(written)) return null;
    if (/^data:/i.test(written)) return 'embedded';
    if (written.length > MAX_ADDRESS_LENGTH) return 'unusable';
    if (++lookedAt > MAX_LOOKED_AT) {
      hasMore = true;
      return null;
    }
    const url = URL.parse(written, base ?? address);
    if (url === null || !isAddress(url.href) || hasCredentials(url)) return 'unusable';
    url.hash = '';
    return url.href.length > MAX_ADDRESS_LENGTH ? 'unusable' : { address: url.href };
  };

  /** What the first of `sources` that names a file says, otherwise the first that says something. */
  const firstOf = (...sources: Source[]): Source =>
    sources.find((source) => typeof source === 'object' && source !== null) ?? sources.find((source) => source !== null) ?? null;

  /** The largest image that a `srcset` and, beside it, a `src` declare. */
  const largest = (srcset: string, src: string): Source => {
    let best: Source = null;
    let bestWidth = 0;
    let bestDensity = 0;
    for (const { text, width, density } of candidatesOf(srcset)) {
      // One with a width always comes before one without.
      if (width === null ? bestWidth > 0 || density <= bestDensity : width <= bestWidth) continue;
      const source = resolve(text);
      if (source === null || typeof source === 'string') {
        best ??= source;
        continue;
      }
      best = source;
      bestWidth = width ?? 0;
      bestDensity = density;
    }
    // By the standard `src` counts as 1x, and not at all beside a width.
    return bestWidth > 0 || bestDensity >= 1 ? best : firstOf(resolve(src), best);
  };

  const onStartTag = (token: Token.TagToken) => {
    const { tagName: name } = token;
    const attribute = (wanted: string) => token.attrs.find(({ name }) => name === wanted)?.value ?? '';

    // In a drawing an element can end with its own tag, as `<title/>`, and has no text to skip then.
    const state = tokenizer.inForeignNode && token.selfClosing ? undefined : TEXT_ELEMENTS.get(name);
    if (state !== undefined) tokenizer.state = state;
    if ((name === 'svg' || name === 'math') && !token.selfClosing) tokenizer.inForeignNode = true;

    if (name === 'template') {
      if (templates > 0 || attribute('shadowrootmode') === '') templates++;
      return;
    }
    if (templates > 0 || hasMore) return;

    if (name === 'base' && base === null) {
      const href = attribute('href');
      const url = href !== '' && href.length <= MAX_ADDRESS_LENGTH ? URL.parse(href, address) : null;
      // Browsers ignore these two.
      if (url !== null && url.protocol !== 'data:' && url.protocol !== 'javascript:') base = url.href;
    } else if (name === 'picture') {
      picture = { source: null };
    } else if (name === 'source' && picture !== null) {
      // Its `src` means nothing here.
      picture.source = firstOf(picture.source, largest(attribute('data-srcset'), ''), largest(attribute('srcset'), ''));
    } else if (name === 'img' || (name === 'image' && !tokenizer.inForeignNode)) {
      // Outside a drawing `<image>` is another name for `<img>`.
      tokenizer.inForeignNode = false; // It ends a drawing left open.
      const source = firstOf(
        // What waits for a script comes first: beside it there is often a small stand-in.
        largest(attribute('data-srcset'), attribute('data-src')),
        largest(attribute('srcset'), attribute('src')),
        picture?.source ?? null,
      );
      if (source === 'embedded') embedded++;
      else if (source === 'unusable') unusable++;
      else if (source !== null && !found.has(source.address)) {
        if (found.size < MAX_IMAGES) found.add(source.address);
        else hasMore = true;
      }
    }
  };

  const onEndTag = ({ tagName: name }: Token.TagToken) => {
    if (name === 'svg' || name === 'math') tokenizer.inForeignNode = false;
    else if (name === 'template' && templates > 0) templates--;
    else if (name === 'picture' && templates === 0) picture = null;
  };

  const skip = () => {};
  const handler: TokenHandler = {
    onStartTag,
    onEndTag,
    onComment: skip,
    onDoctype: skip,
    onEof: skip,
    onCharacter: skip,
    onNullCharacter: skip,
    onWhitespaceCharacter: skip,
  };
  const tokenizer = new Tokenizer({ sourceCodeLocationInfo: false }, handler);
  tokenizer.write(html, true);

  return { addresses: [...found], hasMore, embedded, unusable };
}

/** Where a page must declare its encoding, in bytes from its start. */
const DECLARATION_LENGTH = 1_024;

/**
 * The text of a page, in the encoding of its byte order mark, of the answer, or
 * of its `<meta>`, in this order. Without one that is known it is UTF-8 if it
 * can be, otherwise that of old western pages.
 */
export function decodePage(bytes: Uint8Array, charset: string): string {
  const start = Buffer.from(bytes.subarray(0, DECLARATION_LENGTH)).toString('latin1');
  const mark = /^(?:(\xEF\xBB\xBF)|(\xFE\xFF)|\xFF\xFE)/.exec(start);
  const marked = mark && (mark[1] ? 'utf-8' : mark[2] ? 'utf-16be' : 'utf-16le');
  const declared = /<meta\s[^>]*?charset\s*=\s*["']?\s*([^\s"'/>;]+)/i.exec(start)?.[1] ?? '';
  // It was read as ASCII, so it cannot be UTF-16, whatever it says.
  const inMeta = /^utf-?16/i.test(declared) ? 'utf-8' : declared;
  for (const label of [marked ?? '', charset, inMeta]) {
    if (label === '') continue;
    try {
      return new TextDecoder(label).decode(bytes);
    } catch {
      // Not the name of an encoding.
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
