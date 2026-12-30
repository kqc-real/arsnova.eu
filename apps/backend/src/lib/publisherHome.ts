import {
  APP_LOCALES,
  instanceTitlePrefix,
  publisherHomeMetadata,
  resolveInstanceName,
  resolveInstanceOrigin,
  type PublisherPresentation,
} from '@arsnova/shared-types';
import express from 'express';

function escape(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// Nur den Kopf unserer lokalisierten Angular-Vorlage bearbeiten. Profiltexte werden
// genau einmal als Text eingesetzt und nie erneut als Markup ausgewertet.
function renderHome(
  html: string,
  meta: NonNullable<ReturnType<typeof publisherHomeMetadata>>,
  prefix: string,
  whiteLabel: boolean,
  locale: (typeof APP_LOCALES)[number],
) {
  const end = html.indexOf('</head>');
  if (end < 0) return html;
  const values = new Map<string, string | undefined>([
    ['description', meta.description],
    ['og:title', meta.title],
    ['twitter:title', meta.title],
    ['og:description', meta.description],
    ['twitter:description', meta.description],
    ['og:site_name', meta.siteName],
    ['og:image', meta.image],
    ['og:image:alt', meta.image ? meta.siteName : undefined],
    ['twitter:image', meta.image],
  ]);
  let source = html.slice(0, end);
  if (whiteLabel) {
    // Ausschließlich den JSON-LD-Block des eigenen Prerenderers auslassen,
    // bevor Profilwerte eingesetzt werden. Andere Skripte bleiben unverändert.
    const start = source.indexOf('<script id="arsnova-schema-org" type="application/ld+json">');
    if (start >= 0) {
      const close = source.indexOf('</script>', start);
      if (close >= 0)
        source = source.slice(0, start) + '\n' + source.slice(close + '</script>'.length);
    }
  }
  const head = source.replace(/<title\b[^>]*>[^<]*<\/title>|<meta\b[^>]*>/gi, (tag) => {
    if (tag.startsWith('<title'))
      return meta.title ? '<title>' + escape(prefix + meta.title) + '</title>' : tag;
    const key = tag.match(/\s(?:name|property)="([^"]+)"/)?.[1];
    if (!key) return tag;
    if (meta.image && (key === 'og:image:width' || key === 'og:image:height')) return '';
    const value = values.get(key);
    return value === undefined
      ? tag
      : tag.replace(/\scontent="[^"]*"/, () => ' content="' + escape(value) + '"');
  });
  return head + '<meta name="arsnova-publisher-home" content="' + locale + '">' + html.slice(end);
}

/** Nur /<Sprache>/ ist dynamisch. Die vom Service Worker gehashte index.html bleibt unverändert. */
export function createPublisherHomeRouter(
  readPage: (locale: (typeof APP_LOCALES)[number]) => string | null,
  publicUrl: string | undefined,
  loadProfile: () => Promise<PublisherPresentation | null>,
  timeoutMs = 500,
) {
  const router = express.Router();
  // Die fünf Vorlagen sind pro Build unveränderlich. Nur beim Start lesen.
  const pages = new Map(APP_LOCALES.map((locale) => [locale, readPage(locale)]));
  const origin = resolveInstanceOrigin(publicUrl);
  const prefix = instanceTitlePrefix(resolveInstanceName(origin));
  // Gleichzeitige Aufrufe teilen die Abfrage. Nach Abschluss bleibt kein Profil im Cache.
  let pending: Promise<PublisherPresentation | null> | undefined;
  function fetchProfile() {
    // Ein langsamer Profilspeicher darf die statische Startseite nicht aufhalten.
    let timer: ReturnType<typeof setTimeout>;
    const fallback = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    });
    // Die Antwortfrist beendet keine Datenbankabfrage. Bis zu deren Abschluss
    // erhalten auch spätere Anfragen denselben (ggf. schon statischen) Rückfall.
    const active = Promise.resolve()
      .then(loadProfile)
      .finally(() => {
        clearTimeout(timer);
        pending = undefined;
      });
    return Promise.race([active, fallback]);
  }
  router.get(/^\/([a-z]{2})\/$/, async (req, res, next) => {
    const locale = APP_LOCALES.find((lang) => lang === req.params[0]);
    if (!locale) return next();
    const html = pages.get(locale);
    if (!html) return next();
    try {
      pending ??= fetchProfile();
      const profile = await pending;
      const meta = publisherHomeMetadata(profile, locale, origin);
      if (!meta) return next();
      res
        .set('Cache-Control', 'no-store')
        .type('html')
        .send(renderHome(html, meta, prefix, !!profile?.branding.design?.whiteLabel, locale));
    } catch {
      // Ein fehlendes Profil oder eine nicht verfügbare Datenbank darf den Einstieg nicht blockieren.
      next();
    }
  });
  return router;
}
