// Ungültige Bytes dürfen eine Musterlösung nicht stillschweigend verändern.
export function decodeQuizJson(bytes: ArrayBuffer): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}
