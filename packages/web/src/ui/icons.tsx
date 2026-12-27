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
export const FolderIcon = icon('M2 12V4.5a1 1 0 0 1 1-1h3L7.5 5H13a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z');
export const FileIcon = icon('M9 2H4.5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V5.5L9 2Zm0 0v3.5h3.5');
export const DownloadIcon = icon('M8 2.5v7M5 7l3 3 3-3M3 13h10');
