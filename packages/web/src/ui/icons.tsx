import { classNames } from './class-names.ts';

/*
 * The page's own icons, drawn for it on a grid of 16. Each stands beside words
 * that say the same, so none is announced.
 */

interface IconProps {
  readonly className?: string;
}

function icon(path: string) {
  return function Icon({ className }: IconProps) {
    return (
      <svg
        viewBox="0 0 16 16"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={classNames('size-4 shrink-0', className)}
      >
        <path d={path} />
      </svg>
    );
  };
}

export const CloseIcon = icon('m4 4 8 8M12 4l-8 8');
export const ChevronIcon = icon('m4.5 6.5 3.5 3.5 3.5-3.5');
export const CheckIcon = icon('m3.5 8.5 3 3 6-7');
export const FolderIcon = icon('M2 12V4.5a1 1 0 0 1 1-1h3L7.5 5H13a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z');
export const FileIcon = icon('M9 2H4.5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V5.5L9 2Zm0 0v3.5h3.5');
export const DownloadIcon = icon('M8 2.5v7M5 7l3 3 3-3M3 13h10');
export const ScreenIcon = icon('M3 3h10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm5 8v2.5M5.5 13.5h5');
export const SunIcon = icon('M10.75 8a2.75 2.75 0 1 1-5.5 0 2.75 2.75 0 0 1 5.5 0ZM8 1.5v1M8 13.5v1M1.5 8h1M13.5 8h1M3.4 3.4l.7.7M11.9 11.9l.7.7M12.6 3.4l-.7.7M4.1 11.9l-.7.7');
export const MoonIcon = icon('M13.5 9.5A6 6 0 0 1 6.5 2.5a6 6 0 1 0 7 7Z');
