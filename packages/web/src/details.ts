import type { DetectionResult } from '@ai-media-inspector/core';
import { imageDetails, printable, type DetailRow, type Texts } from '@ai-media-inspector/report';

/** Why an image has its status: the same rows, groups and order as the command. Every text is only ever set as text. */
export function contentOf(texts: Texts, path: string, result: DetectionResult): DocumentFragment {
  const { rows, groups } = imageDetails(texts, result);
  const file: DetailRow = { label: texts.details.labels.file, text: printable(path), source: 'file', explanations: [] };

  const content = document.createDocumentFragment();
  content.append(table([file, ...rows]));
  for (const { title, signals } of groups) {
    content.append(withText('h3', title));
    for (const { kind, meaning, rows } of signals) {
      content.append(withText('h4', kind));
      if (meaning !== null) content.append(withText('p', meaning));
      content.append(table(rows));
    }
  }
  const version = withText('p', texts.rulesVersion(result.rules_version));
  version.className = 'note';
  content.append(version);
  return content;
}

function table(rows: readonly DetailRow[]): HTMLDListElement {
  const table = document.createElement('dl');
  for (const { label, text, source, explanations } of rows) {
    const value = document.createElement('dd');
    if (source === 'tool') value.append(withText('p', text));
    else {
      // Set apart from the words of the tool, and isolated, as a file name is in the list. An address is never a link.
      const own = withText('code', text);
      own.dir = 'auto';
      own.translate = false;
      own.className = source;
      value.append(own);
    }
    for (const explanation of explanations) {
      const paragraph = withText('p', explanation);
      paragraph.className = 'note';
      value.append(paragraph);
    }
    const row = document.createElement('div');
    row.append(withText('dt', label), value);
    table.append(row);
  }
  return table;
}

function withText<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, text: string): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}
