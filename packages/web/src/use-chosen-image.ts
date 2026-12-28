import { useCallback, useRef, useState } from 'react';
import { isDeclared, UNREADABLE, type Refused } from '@imprinta/core';
import { printable } from '@imprinta/report';
import { onlyFile, type droppedItems, type FoundFile } from './files.ts';
import { refusalOf } from './mark-image.ts';
import { readImage, type ScannedImage } from './scan.ts';

/** The one image that a person is declaring something about. */
export interface ChosenImage extends ScannedImage {
  /** Of this choice: the same file chosen again has another. */
  readonly id: number;
  /** Safe to show. */
  readonly name: string;
  /** Why there is nothing to declare: it is already, or it cannot be marked whatever is declared. */
  readonly obstacle: 'declared' | Refused | null;
}

interface ChosenState {
  readonly image: ChosenImage | null;
  readonly isReading: boolean;
  /** How many times in a row more than one file, or a folder, was dropped. */
  readonly wrongDrops: number;
}

const NOTHING: ChosenState = { image: null, isReading: false, wrongDrops: 0 };

/** The image of the section that declares AI, apart from any Scan. A new one takes the place of the one before at once. */
export function useChosenImage() {
  const [state, setState] = useState(NOTHING);
  const lastId = useRef(0);

  const choose = useCallback(async (file: FoundFile): Promise<void> => {
    const id = ++lastId.current;
    setState({ ...NOTHING, isReading: true });
    const image = await read(file, id);
    // Unless another was chosen meanwhile.
    if (lastId.current === id) setState((now) => ({ ...now, image, isReading: false }));
  }, []);

  const takeDropped = useCallback(
    (items: ReturnType<typeof droppedItems>): void => {
      const file = onlyFile(items);
      if (file) void choose(file);
      else setState((now) => ({ ...now, wrongDrops: now.wrongDrops + 1 }));
    },
    [choose],
  );

  const clear = () => {
    lastId.current++;
    setState(NOTHING);
  };
  /** The message on a wrong drop stays until the next thing a person does. */
  const forgetWrongDrops = () => setState((now) => (now.wrongDrops === 0 ? now : { ...now, wrongDrops: 0 }));

  return { ...state, choose, takeDropped, clear, forgetWrongDrops };
}

async function read({ path, open }: FoundFile, id: number): Promise<ChosenImage> {
  const found = await readImage(open).catch((error: unknown) => {
    // No file does this, as far as is known. The page must not wait for ever.
    reportError(error);
    return { result: UNREADABLE, markable: null };
  });
  const image = { path, open, ...found };
  const obstacle = isDeclared(found.result.status) ? 'declared' : await refusalOf(image);
  return { ...image, id, name: printable(path), obstacle };
}
