import { renderCoverBrandHtml } from './session-results-report-layout.util';
import { describe, expect, it } from 'vitest';
import { getSessionResultsReportLabelsDe } from './labels-de';
import {
  buildSessionResultsPdfFooterTemplate,
  buildSessionResultsPlaywrightPdfOptions,
  buildSessionResultsPrintPageFooterCss,
  displayQuizNameForPdfHeader,
} from './session-results-report-pdf-footer.util';

describe('session-results-report-pdf-footer', () => {
  it('baut Playwright-Footer mit Seitenzahlen-Platzhaltern', () => {
    const footer = buildSessionResultsPdfFooterTemplate(getSessionResultsReportLabelsDe());
    expect(footer).toContain('class="pageNumber"');
    expect(footer).toContain('class="totalPages"');
    expect(footer).toContain('Seite');
  });

  it('baut lokalisiertes @page-CSS für Browser-Druck', () => {
    const css = buildSessionResultsPrintPageFooterCss(getSessionResultsReportLabelsDe());
    expect(css).toContain('@bottom-center');
    expect(css).toContain('counter(page)');
    expect(css).toContain('counter(pages)');
    expect(css).toContain('Seite');
  });

  it('liefert visuelle Playwright-PDF-Optionen mit Header/Footer', () => {
    const options = buildSessionResultsPlaywrightPdfOptions(
      getSessionResultsReportLabelsDe(),
      {
        quizName: 'Demo Quiz',
        sessionCode: 'ABC123',
      },
      'visual',
    );
    expect(options.displayHeaderFooter).toBe(true);
    expect(options.footerTemplate).toContain('pageNumber');
    expect(options.headerTemplate).toContain('Demo Quiz');
    expect(options.margin.bottom).toBe('20mm');
    expect(options.tagged).toBe(true);
    expect(options.outline).toBe(true);
  });

  it('liefert PDF/UA-Playwright-Optionen ohne Header/Footer-Templates', () => {
    const options = buildSessionResultsPlaywrightPdfOptions(
      getSessionResultsReportLabelsDe(),
      {
        quizName: 'Demo Quiz',
        sessionCode: 'ABC123',
      },
      'pdfUa',
    );
    expect(options.displayHeaderFooter).toBe(false);
    expect(options.margin.bottom).toBe('14mm');
    expect(options.tagged).toBe(true);
    expect(options.outline).toBe(true);
  });

  it('entfernt Millisekunden-Timestamps aus der Kopfzeilen-Quizbezeichnung', () => {
    expect(displayQuizNameForPdfHeader('Praxis-Showcase · Didaktik-Demo 1784290777950')).toBe(
      'Praxis-Showcase',
    );
    expect(displayQuizNameForPdfHeader('Quiz 1784290777950123')).toBe('Quiz');
    expect(displayQuizNameForPdfHeader('Praxis-Showcase · Didaktik-Demo')).toBe(
      'Praxis-Showcase · Didaktik-Demo',
    );
  });
});

it('hält Verlagskopf und -fuß im Textkontext und wahrt getaggte Berichte', () => {
  const brand = {
    name: 'Schule',
    header: '<Buch>',
    footer: 'Schule & Verlag',
    logo: 'https://example.test/a.png',
  };
  const header = { quizName: 'Test', sessionCode: 'ABC123', brand };
  const labels = getSessionResultsReportLabelsDe();
  const options = buildSessionResultsPlaywrightPdfOptions(labels, header);
  expect(options.headerTemplate).toContain('&lt;Buch&gt;');
  expect(options.footerTemplate).toContain('Schule &amp; Verlag');
  expect(buildSessionResultsPlaywrightPdfOptions(labels, header, 'pdfUa').displayHeaderFooter).toBe(
    false,
  );
  const cover = renderCoverBrandHtml('arsnova.eu', brand);
  expect(cover).not.toContain('example.test');
  expect(cover).not.toContain('arsnova.eu');
  expect(cover).toContain('&lt;Buch&gt;');
});

it('gibt dem lokalen Berichtslogo den maskierten Verlagsnamen als Alternativtext', () => {
  const logo = 'data:image/png;base64,AA==';
  const cover = renderCoverBrandHtml('arsnova.click', { name: 'Schule & Verlag', logo });
  expect(cover).toContain(`src="${logo}"`);
  expect(cover).toContain('alt="Schule &amp; Verlag"');
});
