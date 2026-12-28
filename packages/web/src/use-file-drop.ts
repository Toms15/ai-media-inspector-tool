import { useEffect, useState } from 'react';
import { droppedItems } from './files.ts';

/**
 * Takes what is dropped anywhere on the page: a file dropped beside a smaller
 * target would open in the tab, and what the page holds would be lost. Gives
 * whether files are being dragged over the page.
 */
export function useFileDrop(isEnabled: boolean, take: (items: ReturnType<typeof droppedItems>) => void): boolean {
  const [isDropping, setIsDropping] = useState(false);

  useEffect(() => {
    const listeners = new AbortController();
    const { signal } = listeners;
    const onDragOver = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = isEnabled ? 'copy' : 'none';
      setIsDropping(isEnabled);
    };
    const onDragLeave = (event: DragEvent) => {
      if (event.relatedTarget === null) setIsDropping(false);
    };
    const onDrop = (event: DragEvent) => {
      setIsDropping(false);
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      const items = droppedItems(event.dataTransfer);
      if (isEnabled && items.length > 0) take(items);
    };
    window.addEventListener('dragover', onDragOver, { signal });
    window.addEventListener('dragleave', onDragLeave, { signal });
    window.addEventListener('drop', onDrop, { signal });
    return () => listeners.abort();
  }, [isEnabled, take]);

  return isDropping;
}
