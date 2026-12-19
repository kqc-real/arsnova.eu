import { describe, expect, it } from 'vitest';
import {
  formatNewsInstanceHtml,
  formatNewsInstanceText,
  resolveInfoLandingOrigin,
  resolveInstanceOrigin,
} from './instance-name';

describe('Instanz-URLs in News', () => {
  const instance = resolveInstanceOrigin('https://fragen.example.org/');

  it('ersetzt freistehende Namen und URLs, ohne benachbarte Zeichen zu verschlucken', () => {
    const text = 'arsnova.eu,WWW.arsnova.click! (https://arsnova.eu:8443/de/)';
    expect(formatNewsInstanceText(text, instance)).toBe(
      'fragen.example.org,fragen.example.org! (https://fragen.example.org/de/)',
    );
  });

  it('bewahrt Kontaktadressen, Pfade, Subdomains und ähnlich geschriebene Namen', () => {
    const text =
      'a@www.arsnova.eu /arsnova.click info.arsnova.eu xarsnova.eu a-arsnova.eu arsnova.eu.org';
    expect(formatNewsInstanceText(text, instance)).toBe(text);
  });

  it('übernimmt den aktuellen Host und erhält Sprache, Query und Fragment', () => {
    const html = '<a href="https://arsnova.eu/it/legal/imprint/?x=1&amp;y=2#kontakt">Impressum</a>';
    expect(formatNewsInstanceHtml(html, instance)).toBe(
      '<a href="https://fragen.example.org/it/legal/imprint/?x=1&amp;y=2#kontakt">Impressum</a>',
    );
  });

  it('leitet relative und absolute Links auf lokalisierte Beispielberichte um', () => {
    const example = '<a href="/assets/demo/demo-session-results-30.fr-pdfua.pdf">PDF</a>';
    const target =
      '<a href="https://fragen.example.org/instance-assets/demo/demo-session-results-30.fr-pdfua.pdf">PDF</a>';
    expect(formatNewsInstanceHtml(example, instance)).toBe(target);
    expect(
      formatNewsInstanceHtml(
        example.replace('/assets/', 'https://arsnova.click/en/assets/'),
        instance,
      ),
    ).toBe(target);
    expect(formatNewsInstanceHtml(example, 'https://arsnova.eu')).toBe(
      target.replace('fragen.example.org', 'arsnova.eu'),
    );
  });

  it('übernimmt die Domain in Überschriften, Linkbeschriftungen und News-Bildern', () => {
    const old = [
      '<h2>Neuigkeiten von arsnova.eu</h2>',
      '<a href="https://arsnova.eu/de/">arsnova.eu</a>',
      '<img src="https://arsnova.eu/assets/images/news.png?cv=5" alt="Startseite von arsnova.eu">',
    ].join('');
    expect(formatNewsInstanceHtml(old, instance)).toBe(
      old.replaceAll('arsnova.eu', 'fragen.example.org'),
    );
  });

  it('aktualisiert ausgeschriebene PDF-Linkziele, ohne den folgenden Text zu verändern', () => {
    const old = 'https://arsnova.eu/de/assets/demo/demo-session-results-30.de.pdf';
    const target = `${instance}/instance-assets/demo/demo-session-results-30.de.pdf`;
    const html = `<a class="download" href="${old}"><strong>${old}</strong></a> <span>Kontakt</span>`;
    expect(formatNewsInstanceHtml(html, instance)).toBe(
      `<a class="download" href="${target}"><strong>${target}</strong></a> <span>Kontakt</span>`,
    );
  });

  it('erhält externe Ziele, Info-Links und die Kontaktadresse', () => {
    const html = [
      '<a href="https://info.arsnova.eu/">Projekt</a>',
      '<a href="https://arsnova.eu.example.org/">Extern</a>',
      '<a href="mailto:mail@arsnova.eu">Kontakt</a>',
    ].join('');
    expect(formatNewsInstanceHtml(html, instance)).toBe(html);
  });
});

it('nimmt die erste konfigurierte Origin und erzwingt explizites HTTPS', () => {
  expect(resolveInstanceOrigin(' http://arsnova.click, https://alias.example.org')).toBe(
    'https://arsnova.click',
  );
  expect(resolveInstanceOrigin('https://user@training.example.org')).toBe('https://arsnova.eu');
});

it.each([
  ['https://arsnova.eu', 'https://info.arsnova.eu'],
  ['https://arsnova.click', 'https://info.arsnova.click'],
  ['http://training.example.org:8443, https://alias.example.org', 'https://info.arsnova.eu'],
  ['http://127.0.0.1:4200', 'https://info.arsnova.eu'],
])('leitet die Informationsseite von %s ab', (appOrigin, infoOrigin) => {
  expect(resolveInfoLandingOrigin(appOrigin)).toBe(infoOrigin);
});

it('verwendet eine explizit konfigurierte HTTPS-Origin für den Eigenbetrieb', () => {
  expect(
    resolveInfoLandingOrigin('https://training.example.org', ' https://guide.example.org:8443/ '),
  ).toBe('https://guide.example.org:8443');
});

it.each([
  '',
  'guide.example.org',
  'http://guide.example.org',
  'https://user@guide.example.org',
  'https://guide.example.org/de/',
  'https://guide.example.org/?theme=dark',
  'https://guide.example.org/#features',
])('behält bei ungültiger Info-Origin %j das Standardziel der Instanz', (configuredInfoUrl) => {
  expect(resolveInfoLandingOrigin('https://arsnova.click', configuredInfoUrl)).toBe(
    'https://info.arsnova.click',
  );
});
