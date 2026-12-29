import { useSyncExternalStore, type MouseEvent } from 'react';

/** The sections of the page, in the order of its menu. Each has its name as its address, such as `#how`. */
export const SECTIONS = ['scan', 'declare', 'how'] as const;
export type SectionName = (typeof SECTIONS)[number];

/** The image whose details are open. */
export interface OpenedImage {
  /** The key of the group they go through. */
  readonly group: string;
  /** Its place in the Scan. */
  readonly index: number;
}

interface Place {
  readonly section: SectionName;
  /** Kept, but not shown, while another section is open. */
  readonly opened: OpenedImage | null;
}

/*
 * Where a person is in the page, and the browser's history. There is one of each
 * for the page, so this is not the state of a component.
 *
 * The details of an image have an entry of their own, with the same address as
 * the Report under them, so that Back closes them. The entry says only that they
 * are details, never of which image. They close when that entry is left, whether
 * by Back or by the page itself, so nothing is left behind in the history.
 */

let place: Place = { section: sectionOfAddress(), opened: null };
const listeners = new Set<() => void>();
const scrolled: Partial<Record<SectionName, number>> = {};
/** From when the page asks to go back until it has. */
let isGoingBack = false;

holdScroll();
window.addEventListener('popstate', () => {
  isGoingBack = false;
  holdScroll();
  // Forward, to details that were closed.
  if (isDetailsEntry() && !place.opened) closeDetails();
  arrive();
});
// Reloaded with the details open: the Report is gone.
if (isDetailsEntry()) closeDetails();

export function usePlace(): Place {
  return useSyncExternalStore(subscribe, () => place);
}

/** Where a section was scrolled when it was left. */
export function scrollOf(section: SectionName): number {
  return scrolled[section] ?? 0;
}

export function goTo(section: SectionName): void {
  if (section === place.section) return;
  history.pushState(null, '', `#${section}`);
  holdScroll();
  arrive();
}

/** For `onClick` of a link to a section. */
export function followLink(event: MouseEvent, section: SectionName): void {
  // Left to the browser: a new tab or window.
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  goTo(section);
}

export function openDetails(image: OpenedImage): void {
  pushDetailsEntry();
  show({ ...place, opened: image });
}

/** Another image, in the details that are open. */
export function changeDetails(image: OpenedImage): void {
  show({ ...place, opened: image });
}

/** It takes effect later. Asked twice before then, it would leave the section too. */
export function closeDetails(): void {
  if (isGoingBack) return;
  isGoingBack = true;
  history.back();
}

/** Closes the details at once, because their Report goes away. */
export function dropDetails(): void {
  if (!place.opened) return;
  if (isDetailsEntry()) closeDetails();
  show({ ...place, opened: null });
}

function sectionOfAddress(): SectionName {
  return SECTIONS.find((name) => location.hash === `#${name}`) ?? 'scan';
}

function isDetailsEntry(): boolean {
  const state: unknown = history.state;
  return typeof state === 'object' && state !== null && 'isDetails' in state;
}

function pushDetailsEntry(): void {
  history.pushState({ isDetails: true }, '');
  holdScroll();
}

/**
 * Leaves the scrolling to the page: each section has a place to go back to,
 * which the browser does not know. It holds for one entry of the history, and in
 * WebKit a new one does not take it from the one before.
 */
function holdScroll(): void {
  history.scrollRestoration = 'manual';
}

/** Shows what the present entry of the history is. */
function arrive(): void {
  const section = sectionOfAddress();
  let { opened } = place;
  if (opened && section === 'scan' && !isDetailsEntry()) {
    // Left by typing another address, they are still open: they have a new entry over this one.
    if (place.section !== 'scan') pushDetailsEntry();
    else opened = null;
  }
  show({ section, opened });
}

function show(next: Place): void {
  // The page still shows the section it leaves.
  if (next.section !== place.section) scrolled[place.section] = window.scrollY;
  place = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
