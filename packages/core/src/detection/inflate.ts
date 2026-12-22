/**
 * Input fed per step, in bytes. A step can grow by about a thousand times
 * before the cap is checked again.
 */
const STEP = 256;

export interface Inflated {
  readonly data: Uint8Array;
  /**
   * `complete`: the whole stream was read. `cut`: there was more output than
   * the cap. `broken`: the stream is truncated, corrupt, or followed by other
   * bytes. `DecompressionStream` does not say which, and may drop the output of
   * the last step before the break.
   */
  readonly end: 'complete' | 'cut' | 'broken';
}

/** At most `maxBytes` of the output of a zlib stream, such as compressed PNG text. */
export async function inflate(compressed: Uint8Array, maxBytes: number): Promise<Inflated> {
  const stream = new DecompressionStream('deflate');
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();

  const feed = async (): Promise<void> => {
    for (let offset = 0; offset < compressed.length; offset += STEP) {
      // A copy: the stream takes no view of a shared buffer.
      await writer.write(new Uint8Array(compressed.subarray(offset, offset + STEP)));
    }
    await writer.close();
  };
  // The reader below sees the same failure.
  feed().catch(() => {});

  const data = new Uint8Array(maxBytes);
  let length = 0;
  const output = (end: Inflated['end']): Inflated => ({ data: data.subarray(0, length), end });

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return output('complete');

      const kept = value.subarray(0, maxBytes - length);
      data.set(kept, length);
      length += kept.length;
      if (kept.length < value.length) {
        reader.cancel().catch(() => {});
        return output('cut');
      }
    }
  } catch {
    return output('broken');
  }
}
