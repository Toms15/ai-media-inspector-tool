import { keepHeight } from './keep-height.ts';
import { useTexts } from './language.ts';
import { CloseIcon } from './ui/icons.tsx';

const keepNoticeHeight = keepHeight('--notice-height', uncoverFocused);

interface ScanNoticeProps {
  /** How a Scan ended while another section was open. Null when there is nothing to say. */
  readonly text: string | null;
  readonly onSeeReport: () => void;
  readonly onClose: () => void;
}

/**
 * At the bottom of the window, wherever the page is scrolled, and under the menu
 * of the theme. It has its own room at the end of the page, so that nothing is
 * under it there. The status is always there, so that what it says is announced.
 */
export function ScanNotice({ text, onSeeReport, onClose }: ScanNoticeProps) {
  const { page } = useTexts();
  return (
    <div role="status" className="pointer-events-none sticky bottom-0 z-30 flex justify-center px-4">
      {text !== null && (
        <div ref={keepNoticeHeight} className="pb-4">
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-input bg-popover py-2 pr-2 pl-4 text-sm text-popover-foreground shadow-lg">
            <div className="flex flex-wrap gap-x-3">
              <p>{text}</p>
              <button type="button" onClick={onSeeReport} className="cursor-pointer rounded-sm font-medium underline underline-offset-3">
                {page.seeReport}
              </button>
            </div>
            <button
              type="button"
              aria-label={page.closeNotice}
              title={page.closeNotice}
              onClick={onClose}
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-muted"
            >
              <CloseIcon />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Moves the control that has the focus from under the notice. What takes the focus later stops above it, by page.css. */
function uncoverFocused(notice: HTMLElement): void {
  const focused = document.activeElement;
  // Not a whole section, which has the focus when it is opened.
  if (!focused?.matches('main :is(a, button, input), footer a')) return;
  const { top, bottom } = focused.getBoundingClientRect();
  const covered = notice.getBoundingClientRect();
  if (bottom > covered.top && top < covered.bottom) focused.scrollIntoView({ block: 'nearest' });
}
