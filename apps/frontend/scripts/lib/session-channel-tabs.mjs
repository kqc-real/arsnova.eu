// WebKit kann nach dem Wechsel zwischen Host, Teilnahme und Projektion die
// vorige Seite im Hintergrund halten. Erst den bedienbaren Schalter anklicken,
// dann die Auswahl am selben Kanal prüfen, auch wenn Angular ihn neu rendert.
export async function clickChannelTab(page, index) {
  await page.bringToFront();
  const tab = page.locator('.session-channel-tabs mat-button-toggle').nth(index);
  await tab.getByRole('radio').click({ timeout: 15_000 });
  await tab.getByRole('radio', { checked: true }).waitFor({ state: 'visible', timeout: 10_000 });
}
