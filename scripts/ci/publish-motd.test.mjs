import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { publish } from './publish-motd.mjs';

const message = JSON.parse(
  readFileSync(new URL('../../deploy/motd.json', import.meta.url), 'utf8'),
);

test('MOTD nur einmal anlegen, Änderungen schützen und Sitzung beenden', async () => {
  const active = {
    ...message,
    startsAt: new Date(Date.now() - 60000).toISOString(),
    endsAt: new Date(Date.now() + 60000).toISOString(),
  };
  let saved,
    creates = 0,
    logouts = 0;
  async function request(url, options) {
    assert.equal(url.origin, 'http://127.0.0.1:3000');
    const method = url.pathname.split('.').at(-1);
    if (method !== 'login') assert.equal(options.headers['x-admin-token'], 'session');
    const ok = (data) => Response.json({ result: { data } });
    switch (method) {
      case 'login':
        return ok({ token: 'session' });
      case 'motdList':
        return ok(saved ? [saved] : []);
      case 'motdCreate':
        creates++;
        saved = { ...JSON.parse(options.body), id: 'example' };
        return ok(saved);
      case 'motdGet':
        assert.equal(JSON.parse(url.searchParams.get('input')).id, saved.id);
        return ok(saved);
      case 'logout':
        logouts++;
        return ok({});
      default:
        throw new Error(method);
    }
  }
  await publish(active, request, 'test');
  await publish(active, request, 'test');
  saved.status = 'ARCHIVED';
  await assert.rejects(publish(active, request, 'test'), /weicht ab/);
  assert.equal(creates, 1);
  assert.equal(logouts, 3);
});

test('Keine Anmeldung bei fehlender Sprache oder Archivfreigabe', async () => {
  for (const input of [
    { ...message, locales: {} },
    { ...message, visibleInArchive: false },
    { ...message, status: 'DRAFT' },
  ]) {
    await assert.rejects(
      publish(input, () => assert.fail(), 'test'),
      /Freigabe/,
    );
  }
});
