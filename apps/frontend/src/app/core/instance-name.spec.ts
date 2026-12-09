import { afterEach, describe, expect, it } from 'vitest';
import { resolveInstanceName } from '@arsnova/shared-types';
import { formatInstanceCopy, getInstanceName } from './instance-name';

describe('Instanzname', () => {
  afterEach(() => document.querySelector('meta[name="arsnova-instance-url"]')?.remove());

  it('übernimmt den konfigurierten Host für App-Texte und URLs', () => {
    const meta = document.createElement('meta');
    meta.name = 'arsnova-instance-url';
    meta.content = 'https://quiz.example.org:8443';
    document.head.append(meta);

    expect(getInstanceName()).toBe('quiz.example.org');
    expect(formatInstanceCopy('{{INSTANCE_ORIGIN}} · mail@arsnova.eu')).toBe(
      'https://quiz.example.org:8443 · mail@arsnova.eu',
    );
  });

  it.each([
    undefined,
    'http://127.0.0.1:4200',
    'ftp://quiz.example.org',
    'https://quiz.example.org@localhost',
  ])('nutzt die Standardmarke bei %s', (url) =>
    expect(resolveInstanceName(url)).toBe('arsnova.eu'),
  );
});
