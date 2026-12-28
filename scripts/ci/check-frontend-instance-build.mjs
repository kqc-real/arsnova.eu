import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_LOCALES, INFO_LANDING_ORIGIN_META_NAME } from '@arsnova/shared-types';
import { prepareFrontendInstanceDist } from '../../apps/backend/dist/lib/frontendInstanceDist.js';

const frontendDist = fileURLToPath(new URL('../../apps/frontend/dist/browser', import.meta.url));
const instances = [
  ['https://arsnova.eu', undefined, 'https://info.arsnova.eu'],
  ['https://arsnova.click', undefined, 'https://info.arsnova.click'],
  ['https://training.example.org', undefined, 'https://info.arsnova.eu'],
  ['https://training.example.org', 'https://guide.example.org', 'https://guide.example.org'],
];

for (const [appOrigin, configuredInfoOrigin, infoOrigin] of instances) {
  const instanceDist = prepareFrontendInstanceDist(frontendDist, appOrigin, configuredInfoOrigin);
  for (const locale of APP_LOCALES) {
    const appShell = `/${locale}/index.html`;
    const html = readFileSync(join(instanceDist, appShell), 'utf8');
    const worker = JSON.parse(readFileSync(join(instanceDist, locale, 'ngsw.json'), 'utf8'));
    const footer = html.match(/<a\b[^>]*\bapp-footer__link--external\b[^>]*>/)?.[0];
    const href = footer?.match(/\shref="([^"]+)"/)?.[1];
    const label = `${appOrigin} → ${infoOrigin}, ${appShell}`;

    assert.deepEqual(
      [...html.matchAll(/<meta name="arsnova-instance-url" content="([^"]*)"/g)].map(
        (match) => match[1],
      ),
      [appOrigin],
      `${label}: eindeutige Instanzkennung für den HTTPS-Release-Test`,
    );
    assert.match(
      footer ?? '',
      /\sdata-instance-info-link(?=[\s=>])/,
      `${label}: Info-Link-Markierung`,
    );
    assert.ok(href, `${label}: Footer-Linkziel fehlt`);
    const url = new URL(href);
    assert.equal(url.origin, infoOrigin, label);
    assert.equal(url.pathname, `/${locale}/`, label);
    assert.equal(url.hash, '#features', label);
    assert.ok(
      html.includes(`<meta name="${INFO_LANDING_ORIGIN_META_NAME}" content="${infoOrigin}">`),
      `${label}: Info-Origin für Angular fehlt`,
    );
    assert.ok(
      worker.assetGroups.find((group) => group.name === 'app-shell')?.urls.includes(appShell),
      `${label}: App-Shell fehlt im Service Worker`,
    );
    assert.equal(worker.hashTable[appShell], createHash('sha1').update(html).digest('hex'), label);
  }
}

console.log(
  'Instanzkennungen, Info-Links und PWA-App-Shell-Prüfsummen für alle fünf Sprachversionen geprüft.',
);
