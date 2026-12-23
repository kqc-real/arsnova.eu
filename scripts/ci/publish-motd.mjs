import { isDeepStrictEqual } from 'node:util';

// Runs inside the app container. Only the approved message travels over SSH.
export async function publish(message, request = fetch, secret = process.env.ADMIN_SECRET) {
  if (
    !secret ||
    message.status !== 'PUBLISHED' ||
    !message.visibleInArchive ||
    !['de', 'en', 'fr', 'es', 'it'].every((lang) => message.locales[lang]?.trim()) ||
    !(Date.parse(message.startsAt) <= Date.now() && Date.parse(message.endsAt) > Date.now())
  ) {
    throw new Error('Freigabe, Sprachen, Zeitraum oder Admin-Konfiguration prüfen.');
  }
  let token;
  async function call(path, input, query = false) {
    const url = new URL('http://127.0.0.1:3000/trpc/admin.' + path);
    if (query && input) url.searchParams.set('input', JSON.stringify(input));
    const res = await request(url, {
      method: query ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { 'x-admin-token': token } : {}) },
      body: query ? undefined : JSON.stringify(input),
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(path + ' HTTP ' + res.status);
    return (await res.json()).result.data;
  }
  token = (await call('login', { secret })).token;
  if (!token) throw new Error('Admin-Anmeldung fehlgeschlagen');
  try {
    const rows = await call('motd.motdList', undefined, true);
    const matches = rows.filter((row) => Date.parse(row.startsAt) === Date.parse(message.startsAt));
    if (matches.length > 1) throw new Error('Startzeit mehrdeutig');
    const result = matches.length
      ? await call('motd.motdGet', { id: matches[0].id }, true)
      : await call('motd.motdCreate', message);
    if (!Object.entries(message).every(([key, value]) => isDeepStrictEqual(result[key], value))) {
      throw new Error('Meldung weicht ab. Vor erneutem Start im Admin-Bereich prüfen.');
    }
    console.log('MOTD geprüft', result.id, result.status, result.endsAt);
  } finally {
    await call('logout');
  }
}
