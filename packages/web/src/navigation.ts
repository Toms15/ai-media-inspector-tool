import { useSyncExternalStore, type MouseEvent } from 'react';
import type { Language } from '@imprinta/report';
import { FOLDERS, toSite } from './site.ts';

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
 *
 * Each language has an address of its own too, but a change of language is no
 * step: it changes the address of the present entry, and of the others as they
 * are gone back to.
 */

/** Where the page opens, in the HTML too. */
const FIRST_PLACE: Place = { section: 'scan', opened: null };

let place = FIRST_PLACE;
/** The path of the page in the language it is shown in. */
let path = '';
const listeners = new Set<() => void>();
const scrolled: Partial<Record<SectionName, number>> = {};
/** From when the page asks to go back until it has. */
let isGoingBack = false;

/** Once, before the page is shown, at an address in its language. Gives the section of that address. */
export function startNavigation(language: Language): SectionName {
  path = pathIn(language, language);
  place = { section: sectionOfAddress(), opened: null };
  holdScroll();
  window.addEventListener('popstate', () => {
    isGoingBack = false;
    holdScroll();
    keepPath();
    // Forward, to details that were closed.
    if (isDetailsEntry() && !place.opened) closeDetails();
    arrive();
  });
  // Reloaded with the details open: the Report is gone.
  if (isDetailsEntry()) closeDetails();
  return place.section;
}

export function usePlace(): Place {
  return useSyncExternalStore(subscribe, () => place, () => FIRST_PLACE);
}

/** Gives the page the address of another language, in the same place. Nothing is loaded. */
export function changeAddress(from: Language, to: Language): void {
  path = pathIn(from, to);
  keepPath();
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

/** Whether a click on a link is left to the browser: a new tab or window. */
export function isForNewTab(event: MouseEvent): boolean {
  return event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
}

/** For `onClick` of a link to a section. */
export function followLink(event: MouseEvent, section: SectionName): void {
  if (isForNewTab(event)) return;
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

/** The path of a language, from the present address, which is that of `from`. */
function pathIn(from: Language, language: Language): string {
  return new URL(toSite(from) + FOLDERS[language], location.href).pathname;
}

/** An entry made in the other language takes the address of this one. */
function keepPath(): void {
  if (location.pathname === path) return;
  history.replaceState(history.state, '', path + location.search + location.hash);
  holdScroll();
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
