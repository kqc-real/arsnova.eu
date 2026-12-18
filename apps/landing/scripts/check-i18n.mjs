#!/usr/bin/env node
/**
 * Automated i18n checks for the landing page (Issue #192).
 * Expects a production build in dist/ (runs build when locale pages are missing).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_INSTANCE_NAME,
  resolveInstanceName,
  resolveInstanceOrigin,
} from '../../../libs/shared-types/src/instance-name.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const astroPackagePath = require.resolve('astro/package.json');
const astroPackage = JSON.parse(readFileSync(astroPackagePath, 'utf8'));
const astroCli = join(dirname(astroPackagePath), astroPackage.bin.astro);
const dist = join(root, 'dist');
const appUrl = resolveInstanceOrigin(
  process.env.PUBLIC_APP_URL_V3 || process.env.PUBLIC_FRONTEND_URL,
);
const instanceName = resolveInstanceName(appUrl);
function hasDocumentLanguage(html, locale) {
  return html.match(/<html\b[^>]*?\slang="([^"]+)"/i)?.[1] === (locale === 'en' ? 'en-GB' : locale);
}

const locales = ['de', 'en', 'fr', 'it', 'es'];
const legacyAliases = [
  'schaetzfrage',
  'selbsteinschaetzung',
  'fragenwand',
  'moderationskompass',
  'ablauf',
  'rangliste',
  'barrierefreiheit',
  'vertrauen',
  'vergleich',
];
const canonicalAnchors = [
  'workflow',
  'features',
  'peer-instruction',
  'leaderboard',
  'host-pairing',
  'structured-question-types',
  'numeric-estimate',
  'confidence',
  'qa-wall',
  'moderation-compass',
  'accessibility',
  'trust',
  'comparison',
  'faq',
];
/** Document order for main section ids (Issue #198). */
const sectionOrder = [
  'workflow',
  'features',
  'leaderboard',
  'host-pairing',
  'structured-question-types',
  'numeric-estimate',
  'confidence',
  'qa-wall',
  'moderation-compass',
  'accessibility',
  'trust',
  'comparison',
  'faq',
];
/** Main nav section targets and mandatory labels (Issue #198). */
const navSpec = [
  {
    anchor: 'workflow',
    labels: {
      de: 'Ablauf',
      en: 'How it works',
      fr: 'Fonctionnement',
      it: 'Come funziona',
      es: 'Cómo funciona',
    },
  },
  {
    anchor: 'features',
    labels: {
      de: 'Funktionen',
      en: 'Features',
      fr: 'Fonctionnalités',
      it: 'Funzionalità',
      es: 'Funciones',
    },
  },
  {
    anchor: 'accessibility',
    labels: {
      de: 'Barrierefreiheit',
      en: 'Accessibility',
      fr: 'Accessibilité',
      it: 'Accessibilità',
      es: 'Accesibilidad',
    },
  },
  {
    anchor: 'trust',
    labels: {
      de: 'Vertrauen',
      en: 'Trust',
      fr: 'Confiance',
      it: 'Fiducia',
      es: 'Confianza',
    },
  },
  {
    anchor: 'comparison',
    labels: {
      de: 'Vergleich',
      en: 'Comparison',
      fr: 'Comparatif',
      it: 'Confronto',
      es: 'Comparativa',
    },
  },
  {
    anchor: 'faq',
    labels: {
      de: 'FAQ',
      en: 'FAQ',
      fr: 'FAQ',
      it: 'FAQ',
      es: 'FAQ',
    },
  },
];
const tryNowLabels = {
  de: 'Jetzt ausprobieren',
  en: 'Try it now',
  fr: 'Essayer maintenant',
  it: 'Provalo ora',
  es: 'Probar ahora',
};
const removedNavAnchors = [
  'numeric-estimate',
  'qa-wall',
  'moderation-compass',
  'confidence',
  'host-pairing',
];
const deSmokePhrases = [
  'Verstehen, was deine Gruppe bewegt.',
  'Preset Spielerisch',
  'Die Rangliste, die den Hörsaal mitzieht',
  'Jetzt ausprobieren',
  'Zum Inhalt springen',
  'Menü öffnen',
  'So funktioniert’s',
  'Jetzt live ausprobieren',
  'Häufige Fragen vor dem ersten Einsatz',
  'Bereit für die nächste Live-Session?',
  'Darstellung wählen',
  'Systemeinstellung',
  'Sammlung teilen',
  'Kann ich die Quiz-Sammlung auf einem anderen Gerät',
];

const errors = [];
const fail = (message) => errors.push(message);

/**
 * Always rebuild so checks never pass against a stale dist/ from an older commit.
 * Review #201: a pre-existing locale tree must not short-circuit validation.
 */
function ensureBuild() {
  console.log('Running fresh landing build for i18n checks…');
  // Do not leak Playwright BASE_URL into Vite/Astro import.meta.env.BASE_URL.
  const env = { ...process.env };
  delete env.BASE_URL;
  if (!env.PUBLIC_GITHUB_REPO) {
    const repoResult = spawnSync(process.execPath, [join(root, 'scripts/get-github-repo.mjs')], {
      cwd: root,
      encoding: 'utf8',
    });
    env.PUBLIC_GITHUB_REPO = repoResult.stdout.trim() || 'kqc-real/arsnova.eu';
  }
  // Reuse the Node runtime that launched this check so Astro's Node >=22 contract
  // is not accidentally bypassed by another `npm` executable on PATH.
  const result = spawnSync(process.execPath, [astroCli, 'build'], {
    cwd: root,
    stdio: 'inherit',
    env,
  });
  if (result.status !== 0) {
    fail('Landing build failed');
    return;
  }
  for (const locale of locales) {
    if (!existsSync(join(dist, locale, 'index.html'))) {
      fail(`Fresh build missing locale page: /${locale}/`);
    }
  }
}

function assertDictionaries() {
  const result = spawnSync(
    process.execPath,
    ['--experimental-strip-types', join(root, 'scripts/probe-dicts.ts')],
    {
      cwd: root,
      encoding: 'utf8',
    },
  );
  if (result.status !== 0 || !result.stdout.includes('dictionaries-ok')) {
    fail(`Dictionary key check failed:\n${result.stderr || result.stdout}`);
  }
}

function checkLocalePaths() {
  for (const locale of locales) {
    const indexPath = join(dist, locale, 'index.html');
    if (!existsSync(indexPath)) {
      fail(`Missing built locale path: /${locale}/`);
      continue;
    }
    const html = readFileSync(indexPath, 'utf8');
    if (!hasDocumentLanguage(html, locale)) fail(`/${locale}/ missing html lang="${locale}"`);
    if (
      locale === 'en' &&
      html.includes('Hosted in the EU') !== (instanceName === DEFAULT_INSTANCE_NAME)
    ) {
      fail('/en/ hosting label does not match the configured app instance');
    }
    if (locale === 'en' && html.includes('—')) fail('/en/ should use spaced en dashes');
    if (!html.includes('hreflang="x-default"')) fail(`/${locale}/ missing hreflang x-default`);
    for (const other of locales) {
      if (!html.includes(`hreflang="${other}"`)) fail(`/${locale}/ missing hreflang="${other}"`);
    }
    for (const anchor of canonicalAnchors) {
      if (!html.includes(`id="${anchor}"`)) fail(`/${locale}/ missing canonical anchor #${anchor}`);
    }
    for (const alias of legacyAliases) {
      if (!html.includes(`id="${alias}"`)) fail(`/${locale}/ missing legacy alias #${alias}`);
    }
    if (!html.includes(`${appUrl}/${locale}/`)) {
      fail(`/${locale}/ missing locale-safe app URL ${appUrl}/${locale}/`);
    }
  }
}

// The brand promise must be visible in the H1, not just in SEO metadata.
const brandCopy = {
  de: {
    title: `${instanceName} – Live-Moderation mit KI`,
    headline: 'Verstehen, was deine Gruppe bewegt.',
    lexical: 'Wörter &amp; Wortgruppen',
    topic: 'Themen',
    comparisonHeading: 'Über die Abstimmung hinaus',
    aiQuestion: 'Wie arbeitet die KI bei der Textanalyse?',
    quizTransfer: `überträgt ${instanceName} eine Kopie des gewählten Quiz an den Server`,
    analysisInput: 'analysiert den Text aus Freitextantworten und Q&A-Fragen',
    analysisExclusions: 'filtert sie als Formeln oder Code formatierte Textstellen aus',
    quizLibraryFeature:
      'Lokal im Browser gespeicherte Quiz-Sammlung und Betrieb mit Ausrichtung auf die DSGVO',
  },
  en: {
    title: `${instanceName} – AI-assisted live facilitation`,
    headline: 'Understand what matters to your group.',
    lexical: 'Words &amp; phrases',
    topic: 'Topics',
    comparisonHeading: 'Beyond polling',
    aiQuestion: 'How does AI analyse text?',
    quizTransfer: `${instanceName} sends a copy of the selected quiz to the server`,
    analysisInput: 'analyses text from free-text answers and Q&A questions',
    analysisExclusions: 'filters out text formatted as formulas or code',
    quizLibraryFeature:
      'Quiz library stored locally in the browser and operation with GDPR in mind',
  },
  fr: {
    title: `${instanceName} – Animation en direct avec l’IA`,
    headline: 'Comprends ce qui compte pour ton groupe.',
    lexical: 'Mots et groupes de mots',
    topic: 'Thèmes',
    comparisonHeading: 'Au-delà du vote',
    aiQuestion: 'Comment l’IA analyse-t-elle les textes ?',
    quizTransfer: `${instanceName} envoie une copie du quiz choisi au serveur`,
    analysisInput: 'analyse le texte des réponses libres et des questions du mur de Q&R',
    analysisExclusions: 'écarte les passages mis en forme comme des formules ou du code',
    quizLibraryFeature:
      'Bibliothèque de quiz conservée localement dans le navigateur et fonctionnement dans le respect du RGPD',
  },
  es: {
    title: `${instanceName} – Moderación en directo con IA`,
    headline: 'Entiende lo que le importa a tu grupo.',
    lexical: 'Palabras y expresiones',
    topic: 'Temas',
    comparisonHeading: 'Más allá de las votaciones',
    aiQuestion: '¿Cómo analiza los textos la IA?',
    quizTransfer: `${instanceName} envía al servidor una copia del cuestionario elegido`,
    analysisInput: 'analiza el texto de las respuestas libres y de las preguntas de Q&A',
    analysisExclusions: 'filtra los fragmentos con formato de fórmula o de código',
    quizLibraryFeature:
      'Biblioteca de cuestionarios guardada localmente en el navegador y funcionamiento respetuoso con el RGPD',
  },
  it: {
    title: `${instanceName} – Moderazione in diretta con IA`,
    headline: 'Comprendi ciò che conta per il tuo gruppo.',
    lexical: 'Parole ed espressioni',
    topic: 'Temi',
    comparisonHeading: 'Oltre il voto',
    aiQuestion: 'Come analizza i testi l’IA?',
    quizTransfer: `${instanceName} invia al server una copia del quiz selezionato`,
    analysisInput: 'analizza il testo delle risposte libere e delle domande di Q&A',
    analysisExclusions: 'esclude i passaggi formattati come formule o codice',
    quizLibraryFeature:
      'Raccolta di quiz salvata in locale nel browser e funzionamento nel rispetto del GDPR',
  },
};

function checkBrandPromise() {
  for (const locale of locales) {
    const html = readFileSync(join(dist, locale, 'index.html'), 'utf8');
    const expected = brandCopy[locale];
    const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
    const h1 = html
      .match(/<h1\b[^>]*id="hero-heading"[^>]*>([\s\S]*?)<\/h1>/)?.[1]
      ?.replace(/\s+/g, ' ')
      .trim();
    if (title !== expected.title || title.slice(instanceName.length).length > 50) {
      fail(`/${locale}/ expected concise localized brand title ${JSON.stringify(expected.title)}`);
    }
    if (h1 !== expected.headline) {
      fail(`/${locale}/ expected brand headline ${JSON.stringify(expected.headline)}`);
    }
    const qa = html.match(/id="qa-wall"[\s\S]*?<\/section>/)?.[0] ?? '';
    for (const label of [expected.lexical, expected.topic]) {
      if (!qa.includes(label)) fail(`/${locale}/ missing analysis view ${JSON.stringify(label)}`);
    }
    const comparison = html.match(/id="comparison"[\s\S]*?<\/section>/)?.[0] ?? '';
    for (const phrase of [expected.comparisonHeading, 'Mentimeter', 'Slido']) {
      if (!comparison.includes(phrase)) {
        fail(`/${locale}/ missing comparison copy ${JSON.stringify(phrase)}`);
      }
    }
    const faq = html.match(/id="faq"[\s\S]*?<\/section>/)?.[0] ?? '';
    for (const phrase of [
      expected.aiQuestion,
      expected.quizTransfer,
      expected.analysisInput.replaceAll('&', '&amp;'),
      expected.analysisExclusions,
    ]) {
      if (!faq.includes(phrase)) fail(`/${locale}/ missing FAQ copy ${JSON.stringify(phrase)}`);
    }
    const structuredData = html.match(
      /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/,
    )?.[1];
    try {
      const webApp = JSON.parse(structuredData ?? '')['@graph']?.find(
        (item) => item['@type'] === 'WebApplication',
      );
      if (!webApp?.featureList?.includes(expected.quizLibraryFeature)) {
        fail(`/${locale}/ missing browser quiz-library feature in JSON-LD`);
      }
    } catch {
      fail(`/${locale}/ invalid JSON-LD`);
    }
  }
}

function checkNoGermanFallback() {
  for (const locale of locales) {
    if (locale === 'de') continue;
    const html = readFileSync(join(dist, locale, 'index.html'), 'utf8');
    for (const phrase of deSmokePhrases) {
      if (html.includes(phrase)) {
        fail(`/${locale}/ contains German UI phrase: ${JSON.stringify(phrase)}`);
      }
    }
  }
}

function checkSitemap() {
  const sitemapPath = join(dist, 'sitemap.xml');
  if (!existsSync(sitemapPath)) {
    fail('Missing dist/sitemap.xml');
    return;
  }
  const xml = readFileSync(sitemapPath, 'utf8');
  for (const locale of locales) {
    if (!xml.includes(`/${locale}/`)) fail(`Sitemap missing locale /${locale}/`);
  }
}

function checkRootRedirectPreservesHash() {
  const indexPath = join(dist, 'index.html');
  if (!existsSync(indexPath)) {
    fail('Missing dist/index.html root redirect page');
    return;
  }
  const html = readFileSync(indexPath, 'utf8');
  if (!html.includes('window.location.hash')) {
    fail('Root redirect must preserve window.location.hash for legacy bookmarks');
  }
  if (!html.includes('de/')) {
    fail('Root redirect must target the default locale /de/');
  }
}

function checkLegalPagesOmitHomeHreflang() {
  for (const page of [
    'impressum',
    'datenschutz',
    'fr/impressum',
    'fr/datenschutz',
    'en/impressum',
    'en/datenschutz',
    'es/impressum',
    'es/datenschutz',
    'it/impressum',
    'it/datenschutz',
  ]) {
    const pagePath = join(dist, page, 'index.html');
    if (!existsSync(pagePath)) {
      fail(`Missing built legal page: /${page}/`);
      continue;
    }
    const html = readFileSync(pagePath, 'utf8');
    // Language-switcher anchors may carry hreflang; only head alternates are SEO clusters.
    if (
      html.includes('rel="alternate" hreflang="x-default"') ||
      html.includes('rel="alternate" hreflang="en"')
    ) {
      fail(`/${page}/ must not declare localized-home hreflang alternates`);
    }
  }
}

function checkLocalizedLegalPages() {
  for (const slug of ['impressum', 'datenschutz']) {
    const german = readFileSync(join(dist, slug, 'index.html'), 'utf8');
    const article = german.match(/<article\b[^>]*>([\s\S]*?)<\/article>/)?.[1] ?? '';
    if (!article.includes('mailto:mail@arsnova.eu')) {
      fail(`/${slug}/ missing mailto:mail@arsnova.eu`);
    }
  }
  const legalCopy = {
    en: {
      notice: 'Legal notice',
      privacy: 'Privacy policy',
      country: 'United States',
      article: 'Article',
    },
    fr: {
      notice: 'Mentions légales',
      privacy: 'Politique de confidentialité',
      country: 'États-Unis',
      article: 'article',
    },
    es: {
      notice: 'Aviso legal',
      privacy: 'Política de privacidad',
      country: 'Estados Unidos',
      article: 'artículo',
    },
    it: {
      notice: 'Note legali',
      privacy: 'Informativa sulla privacy',
      country: 'Stati Uniti',
      article: 'articolo',
    },
  };
  for (const [locale, copy] of Object.entries(legalCopy)) {
    const home = readFileSync(join(dist, locale, 'index.html'), 'utf8');
    const sitemap = readFileSync(join(dist, 'sitemap.xml'), 'utf8');
    for (const [slug, title] of [
      ['impressum', copy.notice],
      ['datenschutz', copy.privacy],
    ]) {
      const file = join(dist, locale, slug, 'index.html');
      if (!existsSync(file)) {
        fail(`Missing localized legal page /${locale}/${slug}/`);
        continue;
      }
      const html = readFileSync(file, 'utf8');
      const german = readFileSync(join(dist, slug, 'index.html'), 'utf8');
      const article = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/)?.[1] ?? '';
      const germanArticle = german.match(/<article\b[^>]*>([\s\S]*?)<\/article>/)?.[1] ?? '';
      if (!hasDocumentLanguage(html, locale) || !article.includes(title)) {
        fail(`/${locale}/${slug}/ missing localized language or title`);
      }
      if ((article.match(/<h2\b/g) ?? []).length !== (germanArticle.match(/<h2\b/g) ?? []).length) {
        fail(`/${locale}/${slug}/ must retain every German legal section`);
      }
      if (!html.match(new RegExp(`rel="canonical"[^>]*href="[^"]*/${locale}/${slug}/"`))) {
        fail(`/${locale}/${slug}/ missing its own canonical URL`);
      }
      if (
        !home.match(new RegExp(`href="[^"]*/${locale}/${slug}/"`)) ||
        !sitemap.includes(`/${locale}/${slug}/`)
      ) {
        fail(`/${locale}/${slug}/ missing localized footer link or sitemap entry`);
      }
      const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1];
      const referenceUrl = description?.match(/https:\/\/[^\s]+/)?.[0].replace(/[.:]$/, '');
      if (referenceUrl !== 'https://info.arsnova.eu') {
        fail(`/${locale}/${slug}/ must identify the reference information site in its description`);
      }
      for (const required of [
        'https://info.arsnova.eu',
        appUrl,
        'mailto:mail@arsnova.eu',
        'Juri-Gagarin-Ring 152',
        '99084 Erfurt',
      ]) {
        if (!article.includes(required)) fail(`/${locale}/${slug}/ missing ${required}`);
      }
      if (slug === 'datenschutz') {
        for (const required of [
          'GitHub, Inc. (GitHub Pages)',
          copy.country,
          `${copy.article} 6`,
          `${copy.article} 7`,
          `${copy.article} 15`,
          `${copy.article} 16`,
          `${copy.article} 17`,
          `${copy.article} 18`,
          `${copy.article} 20`,
          `${copy.article} 21`,
          `${copy.article} 77`,
        ]) {
          if (!article.includes(required))
            fail(`/${locale}/${slug}/ missing legal detail ${required}`);
        }
      }
    }
  }
}

/**
 * Exact demo / WCAG / editorial phrases from Issues #192/#194.
 * Only pin strings after the dictionaries have been editorially approved.
 */
const localeContentSmoke = {
  de: {
    accessCodeFaq: 'Kann ich auf meiner Instanz einen Freigabecode für Live-Starts verlangen?',
    structured: [
      'Zuordnen',
      'Sortieren',
      'Kategorisieren',
      'volle oder keine Punkte',
      'In aktiven Runden bleiben Paarung, Soll-Reihenfolge und Zielkategorien verborgen',
    ],
    matrix: [
      'Richtig · geringe Sicherheit',
      'Richtig · mittlere Sicherheit',
      'Richtig · hohe Sicherheit',
      'Falsch · geringe Sicherheit',
      'Falsch · mittlere Sicherheit',
      'Falsch · hohe Sicherheit',
    ],
    round2: '14 Antworten näher am Referenzwert',
    editorial: [
      'auf einer Skala von 1 bis 5 angeben, wie sicher sie sich ihrer Antwort sind',
      'falsche Antworten mit hoher Antwortsicherheit',
      'im jeweiligen didaktischen Kontext relevant sind',
      'Wortwolken mit Bedeutung',
      'Live-Aktualisierung pausiert',
      `Was ${instanceName} auszeichnet`,
      'Die Rangliste, die den Hörsaal mitzieht',
      'Preset Spielerisch',
      'Der Moderationskompass zeigt, was die Gruppe gerade braucht',
      'Was macht der Moderationskompass?',
      'Zuerst fürs Handy',
      'Quiz erstellen und Session leiten – direkt am Smartphone',
      'Kann ich ein Quiz vollständig am Smartphone erstellen und durchführen?',
      'Auf dem Smartphone stehen dir alle Frageformate zur Verfügung',
      'Frei im Raum präsentieren',
      'Mobile Moderation',
      'Ohne Account am Handy',
      'ohne Passwörter zu teilen',
      'Was du mit einem verbundenen Smartphone steuern kannst',
      'Auf langjähriger Erfahrung aufgebaut',
      'technischen Grundlagen für Bereitstellung und Betrieb',
      'Sammlung teilen',
      'per Sync-Link statt per USB-Stick',
      'gemeinsam nutzen und bearbeiten könnt',
      'Kann ich die Quiz-Sammlung auf einem anderen Gerät oder mit Kolleg:innen nutzen?',
    ],
    banned: ['selbstsicher falsch', 'Elaborierte Word Cloud', 'didaktischen Moment passen'],
    workflowSteps: [
      'Quiz vorbereiten',
      'Sammlung teilen',
      'Session starten',
      'Live moderieren',
      'Nachbereiten und exportieren',
    ],
  },
  en: {
    accessCodeFaq: 'Can I require an access code to go live on my instance?',
    structured: [
      'Matching',
      'Ordering',
      'Categorisation',
      'full marks for a completely correct answer',
      'correct pairs, order and categories stay hidden',
    ],
    matrix: [
      'Correct · low confidence',
      'Correct · medium confidence',
      'Correct · high confidence',
      'Incorrect · low confidence',
      'Incorrect · medium confidence',
      'Incorrect · high confidence',
    ],
    round2: '14 answers closer to the reference',
    wcag: 'Conforms to WCAG 2.2 Level AA',
    term: 'numeric estimation question',
    editorial: [
      'A leaderboard that keeps the group engaged',
      'Gamification preset',
      'Answer confidence',
      'Incorrect answers given with high confidence may indicate misconceptions.',
      'The moderation compass helps you choose your next step',
      'What does the moderation compass do?',
      'Host Q&amp;A view',
      'Create and host on a phone',
      'Create and host on your phone',
      'Can I really create a quiz and run a session entirely from my phone?',
      'Create or import any type of question on your phone',
      'Control the presentation from your phone or tablet',
      'No sign-in needed on the phone',
      'The phone can only control the current session',
      'When the host enables “Extra time”, open “Adjust time”',
      'What the connected device can do',
      'Share the library',
      'Use a sync link to open it on a borrowed computer without a USB stick.',
      'use and edit the library together',
      'Can I use my quiz library on another device or with colleagues?',
      'Strong support',
      'Next step',
    ],
    banned: [
      '6-digit code',
      'Best questions',
      'Facilitator view Q&amp;A',
      'partial credit',
      'No deadline',
      'organizations',
      'prioritize',
    ],
    workflowSteps: [
      'Prepare a quiz',
      'Share the library',
      'Start a session',
      'Host live',
      'Review and export',
    ],
  },
  fr: {
    accessCodeFaq:
      'Puis-je exiger un code d’accès pour les lancements en direct sur mon instance ?',
    structured: [
      'Associer',
      'Ordonner',
      'Classer',
      'tous les points ou aucun',
      'les bonnes associations, l’ordre attendu et les catégories cibles restent cachés',
    ],
    matrix: [
      'Réponse correcte · confiance faible',
      'Réponse correcte · confiance moyenne',
      'Réponse correcte · confiance élevée',
      'Réponse incorrecte · confiance faible',
      'Réponse incorrecte · confiance moyenne',
      'Réponse incorrecte · confiance élevée',
    ],
    round2: '14 réponses plus proches de la référence',
    wcag: 'Conforme aux WCAG 2.2, niveau AA',
    term: 'feedback express',
    editorial: [
      'Un classement qui donne du rythme à la session',
      'Style Ludique',
      'Pensé pour le smartphone',
      'Créer et animer depuis un smartphone',
      'Puis-je créer un quiz et animer une session entièrement depuis un smartphone',
      'entièrement sur smartphone et dans tous les formats',
      'Piloter la présentation depuis un téléphone ou une tablette',
      'Sans compte sur le téléphone',
      'Aucun identifiant à partager',
      'Publier les questions uniquement lorsqu’elles sont pertinentes dans le contexte pédagogique.',
      'La boussole de modération t’aide à choisir la prochaine étape',
      'Que fait la boussole de modération ?',
      'La vue d’animation et la vue présentateur donnent accès au quiz,',
      'indiquent les priorités, les désaccords et les besoins de clarification',
      'Vue Q&amp;R de l’animateur',
      'indicateur neutre de progression',
      'mode présentateur',
      'croisement entre l’exactitude des réponses et la confiance',
      'Partager la collection',
      'plutôt qu’avec une clé USB',
      'utiliser et modifier la collection ensemble',
      'Puis-je utiliser la collection de quiz sur un autre appareil ou avec des collègues ?',
    ],
    banned: [
      'sondage express',
      'Q&amp;A',
      '« À suivre »',
      'Vue hôte',
      'En direct immédiatement',
      'montrent priorité, friction',
      'Vue de l’animateur Q&amp;A',
      'flux présentateur',
      'progression neutre',
    ],
    workflowSteps: [
      'Préparer un quiz',
      'Partager la collection',
      'Démarrer une session',
      'Animer en direct',
      'Analyser et exporter',
    ],
  },
  it: {
    accessCodeFaq: 'Posso richiedere un codice di accesso per avviare sessioni sulla mia istanza?',
    structured: [
      'Abbinamento',
      'Ordinamento',
      'Classificazione',
      'tutti i punti oppure nessun punto',
      'gli abbinamenti corretti, l’ordine corretto e le categorie di destinazione',
    ],
    matrix: [
      'Corretta · sicurezza bassa',
      'Corretta · sicurezza media',
      'Corretta · sicurezza alta',
      'Errata · sicurezza bassa',
      'Errata · sicurezza media',
      'Errata · sicurezza alta',
    ],
    round2: '14 risposte più vicine al valore di riferimento',
    wcag: 'Conforme alle WCAG 2.2, livello AA',
    term: 'domanda di stima numerica',
    editorial: [
      'Sicurezza nella risposta',
      'Consenso solido',
      'La bussola di moderazione ti aiuta a scegliere il prossimo passo',
      'Prossimo passo',
      'Crea e conduci dal telefono',
      'tutti i tipi di domanda dal telefono',
      'Controlla la presentazione dal telefono o dal tablet',
      'Senza account sul telefono',
      'Nessuna credenziale da condividere',
      'Condividi la raccolta',
      'computer in prestito',
      'usare e modificare insieme la raccolta',
      'Possibile concezione errata',
      'Rapporto sui risultati',
    ],
    banned: [
      'superficie di moderazione',
      'codice a 6 cifre',
      'Migliori domande',
      'autovalutazione',
      'Prospettiva della bussola',
      'priorità, attrito',
      'flusso presentatore',
      'progresso neutrale',
    ],
    workflowSteps: [
      'Prepara un quiz',
      'Condividi la raccolta',
      'Avvia una sessione',
      'Conduci in diretta',
      'Esamina ed esporta',
    ],
  },
  es: {
    accessCodeFaq: '¿Puedo exigir un código de acceso para iniciar sesiones en mi instancia?',
    structured: [
      'Emparejamiento',
      'Ordenación',
      'Clasificación',
      'todos los puntos o ninguno',
      'los pares correctos, el orden correcto y las categorías de destino',
    ],
    matrix: [
      'Correcta · seguridad baja',
      'Correcta · seguridad media',
      'Correcta · seguridad alta',
      'Incorrecta · seguridad baja',
      'Incorrecta · seguridad media',
      'Incorrecta · seguridad alta',
    ],
    round2: '14 respuestas más próximas al valor de referencia',
    wcag: 'Cumple las WCAG 2.2, nivel AA',
    term: 'pregunta de estimación numérica',
    editorial: [
      'Seguridad en la respuesta',
      'Apoyo claro',
      'La brújula de moderación te ayuda a elegir el siguiente paso',
      'Siguiente paso',
      'Crea y dirige desde el móvil',
      'todos los tipos de pregunta desde el móvil',
      'Controla la presentación desde el móvil o la tableta',
      'Sin cuenta en el teléfono',
      'Sin compartir credenciales',
      'Compartir la biblioteca',
      'ordenador prestado',
      'usar y editar la biblioteca conjuntamente',
      'Posible concepción errónea',
      'Informe de resultados',
    ],
    banned: [
      'en vivo',
      '6 dígitos',
      'Mejores preguntas',
      'autoevaluación',
      'superficie de moderación',
      'palanca fuerte',
      'flujo presentador',
      'El centro no es solo',
      'progreso neutro',
      'Apoyo de lector',
    ],
    workflowSteps: [
      'Preparar un cuestionario',
      'Compartir la biblioteca',
      'Iniciar una sesión',
      'Dirigir en directo',
      'Revisar y exportar',
    ],
  },
};

function checkLocaleContentSmoke() {
  for (const locale of locales) {
    const html = readFileSync(join(dist, locale, 'index.html'), 'utf8');
    const smoke = localeContentSmoke[locale];
    for (const phrase of smoke.structured) {
      if (!html.includes(phrase)) {
        fail(`/${locale}/ missing structured-question phrase ${JSON.stringify(phrase)}`);
      }
    }
    for (const id of ['matching', 'ordering', 'categorisation']) {
      const titleId = `id="structured-${id}-title"`;
      if (html.split(titleId).length !== 2) {
        fail(`/${locale}/ must render exactly one independent ${id} card`);
      }
    }
    for (const label of smoke.matrix) {
      if (!html.includes(label)) fail(`/${locale}/ missing matrix label ${JSON.stringify(label)}`);
    }
    if (!html.includes(smoke.round2)) {
      fail(`/${locale}/ missing round-2 phrase ${JSON.stringify(smoke.round2)}`);
    }
    if (smoke.wcag && !html.includes(smoke.wcag)) {
      fail(`/${locale}/ missing WCAG phrase ${JSON.stringify(smoke.wcag)}`);
    }
    if (smoke.term && !html.includes(smoke.term)) {
      fail(`/${locale}/ missing terminology ${JSON.stringify(smoke.term)}`);
    }
    for (const phrase of smoke.editorial || []) {
      if (!html.includes(phrase)) {
        fail(`/${locale}/ missing editorial phrase ${JSON.stringify(phrase)}`);
      }
    }
    for (const banned of smoke.banned || []) {
      if (html.includes(banned))
        fail(`/${locale}/ contains banned phrase ${JSON.stringify(banned)}`);
    }
    const faqHtml = html.match(/id="faq"[\s\S]*?<\/section>/)?.[0] ?? '';
    const accessCodeFaq = faqHtml
      .match(/<details\b[\s\S]*?<\/details>/g)
      ?.find((item) => item.includes(smoke.accessCodeFaq));
    if (!accessCodeFaq?.includes('/blob/main/README.md#live-starts-mit-freigabecode-absichern"')) {
      fail(`/${locale}/ missing access code FAQ with setup link`);
    }
    const workflowHtml = html.match(/id="workflow"[\s\S]*?<\/section>/)?.[0] ?? '';
    if (!workflowHtml) {
      fail(`/${locale}/ missing #workflow section`);
    } else {
      let pos = -1;
      for (const title of smoke.workflowSteps ?? []) {
        const next = workflowHtml.indexOf(title);
        if (next === -1) {
          fail(`/${locale}/ missing workflow step ${JSON.stringify(title)}`);
          continue;
        }
        if (next < pos) {
          fail(
            `/${locale}/ workflow step order expected ${(smoke.workflowSteps ?? []).join(' → ')}`,
          );
          break;
        }
        pos = next;
      }
    }
  }
}

function checkLanguageSwitcherMarkup() {
  const html = readFileSync(join(dist, 'de', 'index.html'), 'utf8');
  if (html.includes('aria-haspopup')) {
    fail('/de/ language switcher must not use aria-haspopup for disclosure links');
  }
  if (!html.includes('data-language-switcher') || !html.includes('data-lang-menu')) {
    fail('/de/ missing language switcher disclosure markup');
  }
  if (!html.includes('syncLocaleHrefs') || !html.includes("addEventListener('hashchange'")) {
    fail('/de/ must sync locale href hashes on load and hashchange');
  }
  if (!html.includes('id="lang-desktop-button"') || !html.includes('id="lang-mobile-button"')) {
    fail('/de/ missing desktop and mobile language switcher instances');
  }
}

function checkThemeSwitcherMarkup() {
  const html = readFileSync(join(dist, 'de', 'index.html'), 'utf8');
  if (!html.includes('data-theme-switcher') || !html.includes('data-theme-menu')) {
    fail('/de/ missing theme switcher disclosure markup');
  }
  if (html.includes('role="menu"') || html.includes("role='menu'")) {
    fail('/de/ theme switcher must use disclosure buttons, not role=menu');
  }
  if (html.includes('menuitemradio')) {
    fail('/de/ theme switcher must not use menuitemradio');
  }
  if (html.includes('role="radiogroup"') || html.includes('role="radio"')) {
    fail('/de/ theme switcher must use aria-pressed buttons, not radiogroup/radio');
  }
  if (!html.includes('aria-pressed')) {
    fail('/de/ theme switcher missing aria-pressed on options');
  }
  if (html.includes('aria-haspopup')) {
    fail('/de/ theme/language disclosure must not use aria-haspopup');
  }
  if (!html.includes('arsnova-info-color-scheme-v1')) {
    fail('/de/ missing theme storage key arsnova-info-color-scheme-v1');
  }
  if (!html.includes('id="theme-desktop-button"') || !html.includes('id="theme-mobile-button"')) {
    fail('/de/ missing desktop and mobile theme switcher instances');
  }
  for (const phrase of [
    'Darstellung',
    'Systemeinstellung',
    'Hell',
    'Dunkel',
    'Darstellung wählen',
  ]) {
    if (!html.includes(phrase)) fail(`/de/ missing theme phrase ${JSON.stringify(phrase)}`);
  }
  const fr = readFileSync(join(dist, 'fr', 'index.html'), 'utf8');
  if (!fr.includes('Apparence') || !fr.includes('Réglage du système')) {
    fail('/fr/ missing French theme switcher labels');
  }
  const it = readFileSync(join(dist, 'it', 'index.html'), 'utf8');
  if (!it.includes('Aspetto') || !it.includes('Impostazione di sistema')) {
    fail('/it/ missing Italian theme switcher labels');
  }
  const es = readFileSync(join(dist, 'es', 'index.html'), 'utf8');
  if (!es.includes('Apariencia') || !es.includes('Configuración del sistema')) {
    fail('/es/ missing Spanish theme switcher labels');
  }
}

/**
 * Extract hash targets from a contiguous HTML fragment of nav links.
 * Returns anchors in document order (e.g. "workflow").
 */
function extractHashAnchors(fragment) {
  const anchors = [];
  const re = /href="[^"]*?#([a-z0-9-]+)"/gi;
  let match;
  while ((match = re.exec(fragment)) !== null) {
    anchors.push(match[1]);
  }
  return anchors;
}

function extractMainSectionOrder(html) {
  const mainMatch = html.match(/<main\b[^>]*id="main-content"[^>]*>([\s\S]*?)<\/main>/i);
  if (!mainMatch) return null;
  const order = [];
  const re =
    /id="(workflow|features|leaderboard|host-pairing|structured-question-types|numeric-estimate|confidence|qa-wall|moderation-compass|accessibility|trust|comparison|faq)"/g;
  let match;
  while ((match = re.exec(mainMatch[1])) !== null) {
    order.push(match[1]);
  }
  return order;
}

function checkNavAndSectionOrder() {
  const expectedAnchors = navSpec.map((item) => item.anchor);

  for (const locale of locales) {
    const html = readFileSync(join(dist, locale, 'index.html'), 'utf8');

    const desktopHook = html.indexOf('data-main-nav="desktop"');
    const mobileHook = html.indexOf('data-main-nav="mobile"');
    if (desktopHook < 0) {
      fail(`/${locale}/ missing desktop navigation [data-main-nav="desktop"]`);
      continue;
    }
    if (mobileHook < 0) {
      fail(`/${locale}/ missing mobile navigation [data-main-nav="mobile"]`);
      continue;
    }
    // Slice between stable hooks so nested LanguageSwitcher <div>s cannot truncate the match.
    const desktopNavHtml = html.slice(desktopHook, mobileHook);
    const mobileClose = html.indexOf('</ul>', mobileHook);
    const mobileNavHtml =
      mobileClose >= 0 ? html.slice(mobileHook, mobileClose + '</ul>'.length) : '';
    if (!mobileNavHtml) {
      fail(`/${locale}/ missing mobile navigation markup after [data-main-nav="mobile"]`);
      continue;
    }

    const desktopAnchors = extractHashAnchors(desktopNavHtml).filter((anchor) =>
      expectedAnchors.includes(anchor),
    );
    const mobileAnchors = extractHashAnchors(mobileNavHtml).filter((anchor) =>
      expectedAnchors.includes(anchor),
    );

    if (desktopAnchors.join(',') !== expectedAnchors.join(',')) {
      fail(
        `/${locale}/ desktop nav anchors expected ${expectedAnchors.join(' → ')}, got ${desktopAnchors.join(' → ')}`,
      );
    }
    if (mobileAnchors.join(',') !== expectedAnchors.join(',')) {
      fail(
        `/${locale}/ mobile nav anchors expected ${expectedAnchors.join(' → ')}, got ${mobileAnchors.join(' → ')}`,
      );
    }
    if (desktopAnchors.join(',') !== mobileAnchors.join(',')) {
      fail(`/${locale}/ desktop and mobile nav anchors diverge`);
    }

    for (const item of navSpec) {
      const label = item.labels[locale];
      if (!html.includes(`#${item.anchor}`) || !html.includes(label)) {
        fail(`/${locale}/ missing nav label ${JSON.stringify(label)} for #${item.anchor}`);
      }
      // Label must appear as link text next to the hash (desktop + mobile share markup patterns).
      const labelNearHref = new RegExp(
        `href="[^"]*?#${item.anchor}"[^>]*>\\s*${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*<`,
      );
      const labelMatches = html.match(new RegExp(labelNearHref.source, 'g'));
      if (!labelMatches || labelMatches.length < 2) {
        fail(
          `/${locale}/ expected #${item.anchor} labeled ${JSON.stringify(label)} in desktop and mobile nav`,
        );
      }
    }

    const tryNow = tryNowLabels[locale];
    const tryNowMatches = html.match(
      new RegExp(
        `href="[^"]*?#start"[^>]*>\\s*${tryNow.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*<`,
        'g',
      ),
    );
    if (!tryNowMatches || tryNowMatches.length < 2) {
      fail(
        `/${locale}/ CTA ${JSON.stringify(tryNow)} must remain a separate #start control (desktop + mobile)`,
      );
    }
    if (!html.includes('landing-btn-primary') || !html.includes(tryNow)) {
      fail(
        `/${locale}/ CTA ${JSON.stringify(tryNow)} must remain visually emphasized (landing tertiary filled button)`,
      );
    }

    for (const removed of removedNavAnchors) {
      const navHits = [
        ...desktopNavHtml.matchAll(new RegExp(`#${removed}`, 'g')),
        ...mobileNavHtml.matchAll(new RegExp(`#${removed}`, 'g')),
      ];
      if (navHits.length) {
        fail(`/${locale}/ main nav must not link #${removed}`);
      }
    }

    const order = extractMainSectionOrder(html);
    if (!order) {
      fail(`/${locale}/ missing <main id="main-content">`);
      continue;
    }
    if (order.join(',') !== sectionOrder.join(',')) {
      fail(
        `/${locale}/ section order expected ${sectionOrder.join(' → ')}, got ${order.join(' → ')}`,
      );
    }
    if (order.indexOf('features') !== 1 || order.indexOf('workflow') !== 0) {
      fail(`/${locale}/ Workflow must follow Hero and Features must precede spotlights`);
    }
    if (
      order.indexOf('features') > order.indexOf('numeric-estimate') ||
      order.indexOf('features') > order.indexOf('confidence') ||
      order.indexOf('features') > order.indexOf('qa-wall') ||
      order.indexOf('features') > order.indexOf('moderation-compass')
    ) {
      fail(`/${locale}/ #features must start the feature block before spotlights`);
    }

    // Footer remains the compact strip (no multi-column redesign).
    if (!html.includes('©') || !html.includes('Open Source') || !html.includes('MIT')) {
      fail(`/${locale}/ footer copyright strip changed unexpectedly`);
    }
    for (const footerKey of ['impressum', 'datenschutz']) {
      if (!html.includes(`/${footerKey}/`)) fail(`/${locale}/ footer missing /${footerKey}/`);
    }
    if (!html.includes('/legal/accessibility')) {
      fail(`/${locale}/ footer missing accessibility legal link`);
    }
    if (html.includes('app-footer') || html.match(/footer[\s\S]{0,200}grid-cols-3/)) {
      fail(`/${locale}/ footer must not adopt the app's multi-column information architecture`);
    }
  }
}

ensureBuild();
if (!errors.length) assertDictionaries();
if (!errors.length) {
  checkLocalePaths();
  checkBrandPromise();
  checkNoGermanFallback();
  checkSitemap();
  checkRootRedirectPreservesHash();
  checkLegalPagesOmitHomeHreflang();
  checkLocalizedLegalPages();
  checkLocaleContentSmoke();
  checkLanguageSwitcherMarkup();
  checkNavAndSectionOrder();
  checkThemeSwitcherMarkup();
}

if (errors.length) {
  console.error('\nLanding i18n checks failed:\n- ' + errors.join('\n- '));
  process.exit(1);
}

console.log('Landing i18n checks passed:');
console.log(`- locales: ${locales.join(', ')}`);
console.log(`- dictionaries: matching keys`);
console.log(`- canonical anchors + legacy aliases present`);
console.log('- nav IA: six section targets + Comparison, desktop/mobile parity');
console.log(`- section order: ${sectionOrder.join(' → ')}`);
console.log('- sitemap includes all locales');
console.log('- no German UI smoke phrases in en/fr/it/es');
