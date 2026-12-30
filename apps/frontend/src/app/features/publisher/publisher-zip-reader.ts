import { QUIZ_UPLOAD_MAX_PAYLOAD_BYTES } from '@arsnova/shared-types';

const MAX_ARCHIVE_BYTES = 25_000_000;
const MAX_JSON_BYTES = 50_000_000;
const MAX_QUIZZES = 1000;
const MAX_ENTRIES = 2000;
const MAX_FILE_BYTES = QUIZ_UPLOAD_MAX_PAYLOAD_BYTES * 3;

// Never extract to disk or use entry names as object keys. Keep only one decompressed file at a time.
export async function readQuizArchive(
  file: File,
  signal: AbortSignal,
  visit: (path: string, text: string | null) => void,
) {
  if (!file.size || file.size > MAX_ARCHIVE_BYTES) throw new Error('ZIP size');
  const { ZipReader, Uint8ArrayReader } = await import('@zip.js/zip.js/index-native.js');
  signal.throwIfAborted();
  const reader = new ZipReader(new Uint8ArrayReader(new Uint8Array(await file.arrayBuffer())), {
    useWebWorkers: false,
    checkCrc32: true,
    checkOverlappingEntry: true,
    strictness: 'strict',
  });
  const paths = new Set<string>();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let entries = 0,
    bytes = 0;
  try {
    for await (const entry of reader.getEntriesGenerator({ signal })) {
      signal.throwIfAborted();
      if (++entries > MAX_ENTRIES) throw new Error('ZIP entry count');
      const name = entry.filename;
      if (
        entry.directory ||
        !name.toLowerCase().endsWith('.json') ||
        name.startsWith('__MACOSX/') ||
        /(^|\/)\._/.test(name)
      )
        continue;
      if (
        name.length > 1024 ||
        name.startsWith('/') ||
        name.includes('\\') ||
        name.split('/').includes('..') ||
        name.includes('\0') ||
        paths.has(name) ||
        entry.encrypted
      )
        throw new Error('Unsupported ZIP entry');
      paths.add(name);
      const size = entry.uncompressedSize;
      if (
        paths.size > MAX_QUIZZES ||
        !Number.isSafeInteger(size) ||
        size < 0 ||
        size > MAX_FILE_BYTES ||
        (bytes += size) > MAX_JSON_BYTES
      )
        throw new Error('ZIP content limit');
      const buffer = new Uint8Array(size);
      let offset = 0;
      await entry.getData(
        new WritableStream<Uint8Array>({
          write(chunk) {
            signal.throwIfAborted();
            if (offset + chunk.length > size) throw new Error('ZIP size mismatch');
            buffer.set(chunk, offset);
            offset += chunk.length;
          },
        }),
        { signal },
      );
      if (offset !== size) throw new Error('ZIP incomplete');
      let text: string | null;
      try {
        text = decoder.decode(buffer);
      } catch {
        text = null;
      }
      signal.throwIfAborted();
      visit(name, text);
      if (paths.size % 10 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    if (!paths.size) throw new Error('No JSON');
  } finally {
    await reader.close();
  }
}
