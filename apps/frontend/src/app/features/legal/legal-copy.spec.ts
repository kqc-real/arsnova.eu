import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { formatInstanceCopy } from '../../core/instance-name';
import { renderMarkdownWithoutKatex } from '../../shared/markdown-katex.util';

const legalDir = join(dirname(fileURLToPath(import.meta.url)), '../../../assets/legal');
const locales = ['de', 'en', 'fr', 'es', 'it'] as const;

function readLegal(
  slug: string,
  locale: (typeof locales)[number],
  instanceName = 'arsnova.eu',
): string {
  return formatInstanceCopy(
    readFileSync(join(legalDir, `${slug}.${locale}.md`), 'utf8'),
    `https://${instanceName}`,
  );
}

describe('Footer-Rechtstexte', () => {
  it('hält das Impressum in allen Sprachen inhaltlich vollständig', () => {
    for (const locale of locales) {
      const copy = readLegal('imprint', locale);
      expect(copy.match(/^## /gm)).toHaveLength(7);
      expect(copy).toMatch(/IU (?:Internationale Hochschule|International University)/);
      expect(copy).toContain('https://arsnova.eu');
      expect(copy).toContain('https://www.iu-dualesstudium.de');
      expect(copy).toContain('Hetzner Online GmbH');
      expect(copy).toContain('DDG');
      expect(copy).toContain('MStV');
    }
  });

  it.each(['imprint', 'privacy', 'accessibility'])('verlinkt in %s das Projektpostfach', (slug) => {
    for (const locale of locales) {
      const addresses = readLegal(slug, locale).match(/mailto:[^\s)]+/g);
      expect([...new Set(addresses)]).toEqual(['mailto:mail@arsnova.eu']);
    }
  });

  it.each(locales)(
    'ordnet Betreiber, Anschrift und Hosting der Referenzinstanz zu (%s)',
    (locale) => {
      for (const slug of ['imprint', 'privacy']) {
        const reference = readLegal(slug, locale);
        for (const host of ['arsnova.click', 'lernplattform-fortbildung.example.org']) {
          expect(readLegal(slug, locale, host)).toBe(reference);
        }
        const html = renderMarkdownWithoutKatex(reference, { headingStartLevel: 1 });
        const firstSection = html.indexOf('<h2');
        expect(html.slice(0, firstSection)).toContain('href="https://arsnova.eu"');
        expect(html.slice(firstSection)).toContain('Prof. Dr.-Ing. habil. Klaus Quibeldey-Cirkel');
        expect(html).toContain('Juri-Gagarin-Ring 152');
        expect(html).toContain('99084 Erfurt');
        expect(html).toContain('Hetzner Online GmbH');
      }
    },
  );

  it('verwendet in Datenschutz und Barrierefreiheit die informelle Anrede', () => {
    const german = `${readLegal('privacy', 'de')}\n${readLegal('accessibility', 'de')}`;
    const french = `${readLegal('privacy', 'fr')}\n${readLegal('accessibility', 'fr')}`;
    const spanish = `${readLegal('privacy', 'es')}\n${readLegal('accessibility', 'es')}`;

    expect(german).not.toMatch(/\b(?:Sie|Ihnen|Ihre[mnrs]?)\b/);
    expect(french).not.toMatch(/\b(?:vous|votre|vos)\b/i);
    expect(spanish).not.toMatch(
      /\b(?:usted|ustedes)\b|por usted|Sus derechos|pedirle|Su navegador|su institución|su quiz/,
    );
  });

  it('nennt die Zeitoptionen so wie die Oberfläche', () => {
    expect(readLegal('accessibility', 'de')).toContain('**Ohne Frist:**');
    const english = readLegal('accessibility', 'en');
    const catalog = readFileSync(join(legalDir, '../../locale/messages.en.xlf'), 'utf8');
    for (const [id, label] of Object.entries({
      legend: 'Adjust time',
      groupAria: 'Extra time',
      default: 'Standard',
      extended: '10× time',
      off: 'No timer',
    })) {
      const unit = catalog
        .split(`<trans-unit id="sessionVote.timerAccommodation.${id}"`)[1]
        ?.split('</trans-unit>')[0];
      expect(unit).toContain(`<target>${label}</target>`);
      expect(english).toContain(`**${label}**`);
    }
    expect(readLegal('accessibility', 'fr')).toContain('**Sans limite :**');
    expect(readLegal('accessibility', 'es')).toContain('**Sin plazo:**');
    expect(readLegal('accessibility', 'it')).toContain('**Senza scadenza:**');
  });

  it('verwendet die festgelegten Anführungszeichen', () => {
    expect(readLegal('privacy', 'de')).not.toMatch(/[„“]/);
    expect(readLegal('privacy', 'de')).toContain('»arsnova.eu verbessern«');
    expect(readLegal('privacy', 'en')).toContain('“Help improve arsnova.eu”');
    expect(readLegal('privacy', 'fr')).not.toMatch(/« | »/);
    expect(readLegal('privacy', 'fr')).toContain('« Améliore arsnova.eu avec nous »');
    expect(readLegal('privacy', 'es')).not.toMatch(/« | »/);
    expect(readLegal('privacy', 'es')).toContain('«Ayúdanos a mejorar arsnova.eu»');
    expect(readLegal('privacy', 'it')).not.toMatch(/« | »/);
    expect(readLegal('privacy', 'it')).toContain('«Aiutaci a migliorare arsnova.eu»');
  });

  it('beschreibt Textauswertung, den optionalen privaten Dienst und den Import in allen Sprachen', () => {
    const sections = {
      de: [
        'Textauswertung und Quiz-Import',
        'privaten Dienst',
        'externen Chat',
        'mit Labels zu versehen',
      ],
      en: [
        'Text analysis and quiz import',
        'enable a private service',
        'external chat',
        'label questions in the Q&A forum',
      ],
      fr: [
        'Analyse des textes et importation de quiz',
        'activer un service privé',
        'chat externe',
        'attribuer des étiquettes aux questions',
      ],
      es: [
        'Análisis de textos e importación de cuestionarios',
        'activar un servicio privado',
        'chat externo',
        'etiquetar las preguntas del foro',
      ],
      it: [
        'Analisi dei testi e importazione di quiz',
        'attivare un servizio privato',
        'chat esterna',
        'assegnare etichette alle domande del forum',
      ],
    } as const;

    for (const locale of locales) {
      const [heading, optionalProcessing, externalImport, forumLabels] = sections[locale];
      const section = readLegal('privacy', locale)
        .split(`### ${heading}\n`)[1]
        ?.split('\n## 9.')[0];
      expect(section).toContain(optionalProcessing);
      expect(section).toContain(externalImport);
      expect(section).toContain(forumLabels);
      expect(section).toContain('JSON');
    }
  });

  it('enthält keine unbelegte jährliche TÜV-Aussage', () => {
    for (const locale of locales) {
      expect(readLegal('privacy', locale)).not.toMatch(/TÜV|TUV|Rheinland/);
    }
  });
});
