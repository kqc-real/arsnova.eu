import {
  PUBLISHER_RESTORE_MAX_PARTS,
  PUBLISHER_RESTORE_PART_LENGTH,
  type PublisherWorkspaceFile,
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
export function workspaceDownloads(file: PublisherWorkspaceFile, maxBytes = WORKSPACE_FILE_BYTES) {
  const files: WorkspaceDownload[] = [];
  const { documents, restorations, ...metadata } =
    'restorations' in file ? file : { ...file, restorations: undefined };
  const header = new Blob([JSON.stringify(metadata).slice(0, -1), ',"documents":[']);
  const middle = restorations ? '],"restorations":[' : '';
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
    const restoration = restorations?.[index];
    const tooLarge =
      restoration && exceedsRestoreLimit(JSON.stringify({ document, ...restoration }).length);
    const draft = new Blob([JSON.stringify(document)]);
    const history = restoration && new Blob([JSON.stringify(restoration)]);
    const pairBytes = draft.size + (history?.size ?? 0);
    // Ein Kontoexport enthält nur Entwürfe. Im erweiterten Modell kommt der Verlauf hinzu.
    const commas = history ? 2 : 1;
    if (tooLarge || bytes + pairBytes + commas > maxBytes) flush();
    if (drafts.length) {
      drafts.push(',');
      if (history) histories.push(',');
      bytes += commas;
    }
    drafts.push(draft);
    if (history) histories.push(history);
    bytes += pairBytes;
    if (tooLarge) flush(document.quiz.name);
  });
  flush();
  return files;
}
