// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { ZipWriter, Uint8ArrayWriter, Uint8ArrayReader } from '@zip.js/zip.js/index-native.js';
import { readQuizArchive } from './publisher-zip-reader';

async function zip(files: Record<string, string>, level = 6) {
  const writer = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false, level });
  for (const [name, text] of Object.entries(files)) {
    await writer.add(name, new Uint8ArrayReader(new TextEncoder().encode(text)));
  }
  return writer.close();
}
const read = (
  data: Uint8Array<ArrayBuffer>,
  visit = vi.fn(),
  signal = new AbortController().signal,
) => readQuizArchive(new File([data], 'quiz.zip'), signal, visit);

describe('ZIP-Vertrag im Redaktionsbereich', () => {
  it('liest komprimierte JSON-Dateien mit Ordnern und Umlauten in Reihenfolge, überspringt Begleitdateien', async () => {
    const visit = vi.fn();
    await read(
      await zip({
        'a/Größe.JSON': '{"name":"Ö"}',
        'b/Größe.JSON': '{}',
        'readme.txt': 'Text',
        '__MACOSX/._quiz.json': '{}',
        '._quiz.json': '{}',
      }),
      visit,
    );
    expect(visit.mock.calls).toEqual([
      ['a/Größe.JSON', '{"name":"Ö"}'],
      ['b/Größe.JSON', '{}'],
    ]);
  });
  it('weist leere und beschädigte Archive sowie beschädigten Inhalt ab', async () => {
    await expect(read(new Uint8Array([0, 1, 2]))).rejects.toThrow();
    await expect(read(await zip({ 'notes.txt': 'txt' }))).rejects.toThrow();
    const stored = await zip({ 'x.json': '{"key":"sample"}' }, 0);
    const index = Buffer.from(stored).indexOf('sample');
    expect(index).toBeGreaterThan(0);
    stored[index] = 65;
    await expect(read(stored)).rejects.toThrow();
  });
  it('beschränkt die Größe vor dem Einlesen und beim Entpacken', async () => {
    const arrayBuffer = vi.fn();
    await expect(
      readQuizArchive(
        { size: 25_000_001, arrayBuffer } as unknown as File,
        new AbortController().signal,
        vi.fn(),
      ),
    ).rejects.toThrow();
    expect(arrayBuffer).not.toHaveBeenCalled();
    await expect(read(await zip({ 'large.json': ' '.repeat(3_750_001) }))).rejects.toThrow(
      'content limit',
    );
  });
  it('verwirft unzulässige Pfade und bricht vor der nächsten Datei ab', async () => {
    await expect(read(await zip({ '../a.json': '{}' }))).rejects.toThrow();
    const controller = new AbortController();
    const visit = vi.fn(() => controller.abort());
    await expect(
      read(await zip({ 'a.json': '{}', 'b.json': '{}' }), visit, controller.signal),
    ).rejects.toThrow();
    expect(visit).toHaveBeenCalledTimes(1);
  });
});
