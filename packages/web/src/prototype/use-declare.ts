// PROTOTYPE, throwaway: the state of the section that declares AI, above the variants, so that changing one loses nothing.
import { useCallback, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { detect, isAiSystemName, mark, type Declaration, type MarkOutcome } from '@imprinta/core';
import { downloadedCopyName } from '@imprinta/report';
import { download } from '../download.ts';
import type { FoundFile, Listing } from '../files.ts';
import { markImage } from '../mark-image.ts';
import { listedImages, type ListedImage } from '../report-images.ts';
import { scan } from '../scan.ts';

export type Origin = Declaration['origin'];
type Refused = Extract<MarkOutcome, { outcome: 'refused' }>;

interface State {
  readonly image: ListedImage | null;
  /** Why there is no form for the image. */
  readonly refused: Refused | null;
  readonly isReading: boolean;
  /** Whether more than one image was dropped. */
  readonly isTooMany: boolean;
  readonly origin: Origin | null;
  readonly aiSystem: string;
  readonly isOriginMissing: boolean;
  readonly isNameWrong: boolean;
  readonly outcome: MarkOutcome | 'working' | null;
  /** The last step that C has open. */
  readonly isReviewing: boolean;
}

const EMPTY: State = {
  image: null,
  refused: null,
  isReading: false,
  isTooMany: false,
  origin: null,
  aiSystem: '',
  isOriginMissing: false,
  isNameWrong: false,
  outcome: null,
  isReviewing: false,
};

/** The ids of what takes the focus when what had it goes away. */
export const CHOOSE_ID = 'declare-choose';
export const IMAGE_ID = 'declare-image';
export const ORIGIN_ID = 'declare-origin';
export const NAME_ID = 'declare-name';
export const DONE_ID = 'declare-done';
export const COPY_ID = 'declare-copy';

export function useDeclare() {
  const [state, setState] = useState(EMPTY);
  /** Goes up with each image and each clearing: what is still to come of the one before is dropped. */
  const turn = useRef(0);
  const change = (next: Partial<State>, focus?: string) => {
    // Said until the next thing a person does.
    flushSync(() => setState((old) => ({ ...old, isTooMany: false, ...next })));
    if (focus) document.getElementById(focus)?.focus();
  };

  const pick = useCallback(async (list: (signal: AbortSignal) => Listing | Promise<Listing>) => {
    const { files, unreadableFolders } = await list(new AbortController().signal);
    const [file] = files;
    // A path with a folder in it: the folder was dropped, even if it holds one image.
    if (!file || files.length > 1 || unreadableFolders > 0 || file.path.includes('/')) return change({ isTooMany: true });

    const own = ++turn.current;
    change({ ...EMPTY, isReading: true });
    const image = await read(file);
    const refused = await refusalOf(image);
    if (turn.current === own) change({ image, refused, isReading: false }, IMAGE_ID);
  }, []);

  const clear = () => {
    turn.current++;
    change(EMPTY, CHOOSE_ID);
  };

  /** Whether the form can go on. When it cannot, it says why. */
  const check = (): Declaration | null => {
    const { origin, aiSystem } = state;
    const isNameWrong = aiSystem !== '' && !isAiSystemName(aiSystem);
    change({ isOriginMissing: origin === null, isNameWrong, outcome: null }, origin === null ? ORIGIN_ID : isNameWrong ? NAME_ID : undefined);
    return origin === null || isNameWrong ? null : { origin, aiSystem: aiSystem === '' ? null : aiSystem };
  };

  const submit = async () => {
    const { image, outcome: before } = state;
    if (!image || before === 'working') return;
    const declaration = check();
    if (!declaration) return;
    const own = turn.current;
    change({ outcome: 'working' });
    const outcome = await markImage(image, declaration);
    if (turn.current !== own) return;
    if (outcome.outcome === 'marked') download(outcome.file, copyOf(image));
    change({ outcome }, outcome.outcome === 'marked' ? DONE_ID : undefined);
  };

  const isWorking = state.outcome === 'working';
  return {
    ...state,
    isWorking,
    isDone: state.outcome !== null && state.outcome !== 'working' && state.outcome.outcome === 'marked',
    copy: state.image ? copyOf(state.image) : '',
    pick,
    clear,
    submit,
    setOrigin: (origin: Origin) => !isWorking && change({ origin, isOriginMissing: false, outcome: null }),
    setAiSystem: (aiSystem: string) => change({ aiSystem, isNameWrong: false, outcome: null }),
    review: () => check() && change({ isReviewing: true }, COPY_ID),
    unreview: () => change({ isReviewing: false, outcome: null }, ORIGIN_ID),
  };
}

export type Declare = ReturnType<typeof useDeclare>;

function copyOf({ path }: ListedImage): string {
  return downloadedCopyName(path.slice(path.lastIndexOf('/') + 1));
}

async function read(file: FoundFile): Promise<ListedImage> {
  const { images } = await scan([file], new AbortController().signal, () => {});
  // A Scan leaves out what is not an image at all. Here it was chosen by name, and has an answer.
  const read = images[0] ?? { ...file, result: await detect(await file.open()), markable: null };
  return listedImages([read])[0]!;
}

/**
 * Why neither origin can be written, or null. `isMarkable` is not enough: it
 * lets through files that `mark` refuses whatever is declared, such as those
 * with C2PA that does not declare AI. So both are tried, and nothing is saved.
 */
async function refusalOf({ open, markable }: ListedImage): Promise<Refused | null> {
  try {
    const file = await open();
    const generated = await mark(file, { origin: 'generated', aiSystem: null });
    if (generated.outcome !== 'refused') return markable ? null : { outcome: 'refused', reason: 'already_marked', existing: null };
    const edited = await mark(file, { origin: 'edited', aiSystem: null });
    if (edited.outcome !== 'refused') return markable ? null : { outcome: 'refused', reason: 'already_marked', existing: null };
    return generated;
  } catch {
    return { outcome: 'refused', reason: 'unreadable', existing: null };
  }
}
