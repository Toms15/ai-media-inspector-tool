import { InfoIcon, XIcon } from 'lucide-react';
import { keepHeight } from './keep-height.ts';
import { useTexts } from './language.ts';
import { Alert, AlertAction, AlertDescription, AlertTitle } from './ui/alert.tsx';
import { Button } from './ui/button.tsx';

const keepNoticeHeight = keepHeight('--notice-height', uncoverFocused);

interface ScanNoticeProps {
  /** How a Scan ended while another section was open. Null when there is nothing to say. */
  readonly text: string | null;
  readonly onSeeReport: () => void;
  readonly onClose: () => void;
}

/**
 * At the bottom of the window, wherever the page is scrolled. It has its own
 * room at the end of the page, so that nothing is under it there. The status is
 * always there, so that what it says is announced.
 */
export function ScanNotice({ text, onSeeReport, onClose }: ScanNoticeProps) {
  const { page } = useTexts();
  return (
    <div role="status" className="pointer-events-none sticky bottom-0 z-40 flex justify-center px-4">
      {text !== null && (
        <div ref={keepNoticeHeight} className="w-full max-w-sm pb-4">
          <Alert className="pointer-events-auto bg-popover text-popover-foreground shadow-lg">
            {/* With the text at 200% on a phone, a long word needs its room. */}
            <InfoIcon className="max-[16rem]:hidden" />
            <AlertTitle>{text}</AlertTitle>
            <AlertDescription>
              <Button variant="link" size="sm" className="px-0 underline" onClick={onSeeReport}>
                {page.seeReport}
              </Button>
            </AlertDescription>
            <AlertAction>
              <Button variant="ghost" size="icon-sm" aria-label={page.closeNotice} title={page.closeNotice} onClick={onClose}>
                <XIcon />
              </Button>
            </AlertAction>
          </Alert>
        </div>
      )}
    </div>
  );
}

/** Moves the control that has the focus from under the notice. What takes the focus later stops above it, by page.css. */
function uncoverFocused(notice: HTMLElement): void {
  const focused = document.activeElement;
  // Not a whole section, which has the focus when it is opened.
  if (!focused?.matches('main :is(a, button, input, [role=radio]), footer a')) return;
  // A radio is shown with the whole card it is in, which has the ring.
  const shown = focused.closest('label') ?? focused;
  const { top, bottom } = shown.getBoundingClientRect();
  const covered = notice.getBoundingClientRect();
  if (bottom > covered.top && top < covered.bottom) shown.scrollIntoView({ block: 'nearest' });
}
