import type { FocusEvent } from 'react';

/**
 * For `onFocus` of what scrolls under the header: brings a control that takes
 * the focus by keyboard clear of it, and of the edges, with the room that
 * page.css asks for. Firefox leaves one that is partly in sight where it is, and
 * WebKit a text field.
 */
export function uncoverFocus({ currentTarget, target, relatedTarget }: FocusEvent<HTMLElement>): void {
  // The focus of an open dialog comes here too, through React.
  if (!currentTarget.contains(target) || !target.matches(':is(a, button, input, [role=radio]):focus-visible')) return;
  // A radio is shown with the whole card it is in, which has the ring.
  const shown = target.closest('label') ?? target;
  const { top, bottom } = shown.getBoundingClientRect();
  // From nowhere, it may only be the window that has the focus again: a page scrolled away from the control stays there.
  if (!relatedTarget && (bottom < 0 || top > window.innerHeight)) return;
  // One too high to be whole, as a row can be with very large text, is shown from its start: `nearest` could show only its end.
  const { scrollMarginTop, scrollMarginBottom } = getComputedStyle(shown);
  const isTooHigh = bottom - top + parseFloat(scrollMarginTop) + parseFloat(scrollMarginBottom) > window.innerHeight;
  shown.scrollIntoView({ block: isTooHigh ? 'start' : 'nearest' });
}
