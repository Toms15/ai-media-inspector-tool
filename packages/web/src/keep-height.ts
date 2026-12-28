import type { RefCallback } from 'react';

/**
 * For `ref`: keeps the height of an element in a property of the root, for the
 * room that page.css leaves to what is over the page. It changes with the text
 * and the width. `onChange` comes after it. What is over a part of the page only
 * says in `where`: a property of the root has the browser style all of it again.
 */
export function keepHeight(
  property: `--${string}`,
  onChange?: (element: HTMLElement) => void,
  where = (element: HTMLElement) => element.ownerDocument.documentElement,
): RefCallback<HTMLElement> {
  return (element) => {
    if (!element) return;
    const { style } = where(element);
    const observer = new ResizeObserver(() => {
      style.setProperty(property, `${element.offsetHeight}px`);
      onChange?.(element);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      style.removeProperty(property);
    };
  };
}
