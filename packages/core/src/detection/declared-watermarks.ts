import { cutUtf8 } from '../domain/text.ts';

/** Longest algorithm name kept, in bytes. The longest listed one has 42. */
const MAX_NAME_LENGTH = 100;

/*!
 * Algorithm names from the C2PA soft binding algorithm list, as of 2026-12-14
 * (https://sbal.c2pa.org), by the Coalition for Content Provenance and
 * Authenticity (C2PA), under CC BY 4.0
 * (https://creativecommons.org/licenses/by/4.0/). Changed: only the names of
 * the fingerprints and of the watermarks for images are kept.
 */
// It is the plugin's copy, and is never fetched.

/** The algorithms of type `watermark` for images. */
const WATERMARKS: ReadonlySet<string> = new Set([
  'ai.contentlens.image.basewmk',
  'ai.contentlens.image.customwmk',
  'ai.contentlens.image.ensemblewmk',
  'ai.label4.watermark.walrus',
  'ai.steg.api',
  'ai.trufo.pawprint.watermark',
  'ai.verda.watermark.image.1',
  'ai.wazza.videoseal.1',
  'app.overlai.watermark.1',
  'castLabs.watermark.1',
  'com.adobe.trustmark.C',
  'com.adobe.trustmark.F',
  'com.adobe.trustmark.P',
  'com.adobe.trustmark.Q',
  'com.aiwatermark.pixelseal.1',
  'com.digimarc.validate.1',
  'com.dreamartfields.signature.2',
  'com.etchv.watermark.1',
  'com.imatag.lamark.v1',
  'com.markany.watermark.1',
  'com.mentaport.watermark.1',
  'com.microsoft.invismark.1',
  'com.museblossom.contentsdefence.1',
  'com.nagra.nexguard.watermark.1',
  'com.originalpictures.pixelseal.1',
  'com.originalpictures.videoseal-image.1',
  'com.quatvision.quatmark.1',
  'com.widar.watermark.1',
  'es.lumatrace',
  'eu.sasha.softbinding.v1',
  'io.blockfact.audio.watermark.32',
  'io.blockfact.image.watermark.32',
  'io.diker.sigi.v1',
  'me.reconize.videoseal.1',
  'no.incremental.jeevo.videoseal-1.0',
]);

/** The algorithms of type `fingerprint`, for any medium. */
const FINGERPRINTS: ReadonlySet<string> = new Set([
  'ai.trufo.pawprint.fingerprint',
  'com.adobe.icn.dense',
  'com.art-koffee.phash.1',
  'com.digicaps.fingerprint.1',
  'com.encypher.text.fingerprint.1',
  'com.evixar.efp.type3.1',
  'com.joinmonolith.sha256',
  'com.originalpictures.audfprint.1',
  'com.originalpictures.chromaprint.1',
  'com.originalpictures.dinov2-lsh256.1',
  'com.originalpictures.dinov2.1',
  'com.originalpictures.pdq.1',
  'com.originalpictures.tmk-pdqf.1',
  'com.originalpictures.vpdq.1',
  'com.ottxp.koltheia.photonote.1',
  'com.writerslogic.text-fingerprint.1',
  'com.writerslogic.text-minhash.1',
  'com.writerslogic.text-structure.1',
  'io.iscc.v0',
  'tech.lumid.fingerprint.v1',
]);

/**
 * Tells which invisible watermarks a C2PA manifest declares (plugin ADR 0016).
 * They are declared, not found: the pixels are never read.
 *
 * An action can say that a watermark was inserted. A soft binding names an
 * algorithm, but only the C2PA list tells whether that is a watermark or a
 * fingerprint. So a listed watermark counts on its own and a listed fingerprint
 * never does. An unlisted algorithm only gives its name to a watermark an
 * action inserted, when no other soft binding could be the one describing it.
 */
export class DeclaredWatermarks {
  /** Whether an action inserted a watermark that a soft binding of the manifest describes. */
  #isBound = false;
  /** Whether an action inserted a watermark that no soft binding describes. */
  #isUnbound = false;
  readonly #listed = new Set<string>();
  /** Algorithms outside the list, not cut, so that two long ones stay two. Empty for one that cannot be told or shown. */
  readonly #unlisted = new Set<string>();

  /** Notes the name of an action, which is untrusted. */
  readAction(name: unknown): void {
    switch (name) {
      case 'c2pa.watermarked': // The one of C2PA 2.0, now deprecated.
      case 'c2pa.watermarked.bound':
        this.#isBound = true;
        break;
      case 'c2pa.watermarked.unbound':
        this.#isUnbound = true;
        break;
    }
  }

  /**
   * Notes the algorithm of a soft binding, which is untrusted. Null is one that
   * could not be read: it could be the one that describes the watermark.
   */
  readSoftBinding(algorithm: unknown): void {
    if (typeof algorithm !== 'string') this.#unlisted.add('');
    else if (WATERMARKS.has(algorithm)) this.#listed.add(algorithm);
    // Only printable ASCII without spaces is a name: anything else could be free text.
    else if (!FINGERPRINTS.has(algorithm)) this.#unlisted.add(/^[\x21-\x7e]+$/.test(algorithm) ? algorithm : '');
  }

  /** The algorithm of each declared watermark, each once. Empty for one the manifest does not name, or not without doubt. */
  get algorithms(): ReadonlySet<string> {
    const names = new Set(this.#listed);
    if (this.#isBound && names.size === 0) {
      const [name = '', another] = this.#unlisted;
      names.add(another === undefined ? cutUtf8(name, MAX_NAME_LENGTH) : '');
    }
    if (this.#isUnbound) names.add('');
    return names;
  }
}
