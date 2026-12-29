import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const catalogs = new Map();

// Read the approved literal messages, independently of Angular's runtime locale.
export function message(locale, key) {
  assert.ok(['de', 'en', 'fr', 'it', 'es'].includes(locale));
  if (!catalogs.has(locale)) {
    const path = new URL(
      '../src/locale/messages.' + (locale === 'de' ? 'en' : locale) + '.xlf',
      import.meta.url,
    );
    const xml = new JSDOM(readFileSync(path, 'utf8'), { contentType: 'text/xml' });
    const values = new Map();
    for (const unit of xml.window.document.getElementsByTagName('trans-unit')) {
      const value = unit.getElementsByTagName(locale === 'de' ? 'source' : 'target')[0];
      if (value && !value.childElementCount)
        values.set(unit.getAttribute('id'), value.textContent.trim());
    }
    xml.window.close();
    catalogs.set(locale, values);
  }
  const value = catalogs.get(locale).get(key);
  assert.ok(value, locale + ' ' + key);
  return value;
}

export async function assertLanguage(page, locale) {
  assert.equal(new URL(page.url()).pathname.split('/')[1], locale);
  assert.equal(await page.locator('html').getAttribute('lang'), locale === 'en' ? 'en-GB' : locale);
}
