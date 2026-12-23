import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { expect } from 'vitest';

const videos: Record<string, string> = JSON.parse(readFileSync('../../deploy/videos.json', 'utf8'));

export function expectVideoAsset(base: string): void {
  const file = base + '.mp4';
  const checksum = videos[file.slice('src/assets/videos/'.length)];
  expect(checksum).toMatch(/^[a-f0-9]{64}$/);
  if (existsSync(file)) {
    expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(checksum);
  }
}
