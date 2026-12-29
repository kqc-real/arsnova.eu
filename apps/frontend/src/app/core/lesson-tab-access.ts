// Beim Duplizieren und beim Wiederherstellen eines geschlossenen Tabs können
// Browser den kompletten sessionStorage kopieren. Nur ein Reload übernimmt
// tabgebundene Zugänge in ein neues Dokument. Der Server prüft jeden Nachweis.
export function discardCopiedLessonAccess(navigation: NavigationTimingType | undefined): void {
  if (navigation === 'reload') return;
  let storage: Storage;
  try {
    storage = window.sessionStorage;
  } catch {
    // Gesperrter Browserspeicher enthält keine für die App lesbaren Nachweise.
    return;
  }
  const host = 'arsnova-host-browser-capability-';
  const participant = 'arsnova-participant-capability-';
  // Snapshot vor dem Entfernen, damit sich die Indizes nicht verschieben.
  for (const key of Object.keys(storage)) {
    if (key.startsWith(host)) {
      const code = key.slice(host.length);
      storage.removeItem('arsnova-host-token:' + code);
      storage.removeItem('arsnova-host-role:' + code);
      storage.removeItem(key);
    } else if (key.startsWith(participant)) {
      const code = key.slice(participant.length);
      storage.removeItem('arsnova-participant-' + code);
      storage.removeItem('arsnova-nickname-' + code);
      storage.removeItem('arsnova-join-arrival:' + code);
      storage.removeItem('arsnova-team-confirmation:' + code);
      storage.removeItem(key);
    } else if (key.startsWith('arsnova-book-attempt-') || key.startsWith('arsnova-join-attempt-')) {
      // Eine noch offene Wiederholung könnte den persönlichen Nachweis neu ausstellen.
      storage.removeItem(key);
    }
  }
}
