import {
  PUBLISHER_RESTORE_MAX_PARTS,
  PUBLISHER_RESTORE_PART_LENGTH,
  type PublisherWorkspaceExport,
} from '@arsnova/shared-types';

export const WORKSPACE_FILE_BYTES = 100 * 1024 * 1024;
export const restoreSizeWarning = $localize`:@@publisher.restoreTooLarge:Dieses Quiz lässt sich nicht wiederherstellen. Mit Verlauf überschreitet es die Grenze von 30 Millionen UTF-16-Codeeinheiten.`;

export function exceedsRestoreLimit(units: number) {
  return units > PUBLISHER_RESTORE_MAX_PARTS * PUBLISHER_RESTORE_PART_LENGTH;
}

export interface WorkspaceDownload {
  blob: Blob;
  archiveOnly?: string;
}

// Keep each signed document and its history together. The file picker counts UTF-8 bytes,
// while the restore RPC slices the compact entry by UTF-16 code units.
export function workspaceDownloads(
  file: PublisherWorkspaceExport,
  maxBytes = WORKSPACE_FILE_BYTES,
) {
  const files: WorkspaceDownload[] = [];
  const { documents, restorations, ...metadata } = file;
  const header = new Blob([JSON.stringify(metadata).slice(0, -1), ',"documents":[']);
  const middle = '],"restorations":[';
  const end = ']}';
  const emptyBytes = header.size + middle.length + end.length;
  const drafts: BlobPart[] = [];
  const histories: BlobPart[] = [];
  let bytes = emptyBytes;
  function flush(archiveOnly?: string) {
    if (!drafts.length) return;
    const blob = new Blob([header, ...drafts, middle, ...histories, end], {
      type: 'application/json',
    });
    files.push({ blob, archiveOnly });
    drafts.length = histories.length = 0;
    bytes = emptyBytes;
  }
  documents.forEach((document, index) => {
    const restoration = restorations[index]!;
    const tooLarge = exceedsRestoreLimit(JSON.stringify({ document, ...restoration }).length);
    const draft = new Blob([JSON.stringify(document)]);
    const history = new Blob([JSON.stringify(restoration)]);
    const pairBytes = draft.size + history.size;
    // Each additional pair adds one comma to each array.
    if (tooLarge || bytes + pairBytes + 2 > maxBytes) flush();
    if (drafts.length) {
      drafts.push(',');
      histories.push(',');
      bytes += 2;
    }
    drafts.push(draft);
    histories.push(history);
    bytes += pairBytes;
    if (tooLarge) flush(document.quiz.name);
  });
  flush();
  return files;
}
