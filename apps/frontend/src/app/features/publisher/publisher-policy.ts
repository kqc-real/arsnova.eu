import type { PublisherProtection, PublisherProtectionStatus } from '@arsnova/shared-types';

export function protectionLabel(mode: PublisherProtection) {
  switch (mode) {
    case 'OPEN':
      return $localize`:@@protection.open:Offener Start`;
    case 'PASSWORD':
      return $localize`:@@lesson.password:Quizpasswort`;
    case 'TOKEN':
      return $localize`:@@lesson.token:Quiztoken`;
  }
}

export function protectionSummary(status: PublisherProtectionStatus) {
  const origin = status.choice
    ? $localize`:@@protection.explicit:Für dieses Quiz gewählt`
    : status.rule.allowed.length === 1
      ? $localize`:@@protection.fixed:Von der Instanz festgelegt`
      : $localize`:@@protection.inherited:Instanzstandard`;
  return [
    protectionLabel(status.choice ?? status.rule.default),
    origin,
    status.blocked
      ? $localize`:@@protection.forbidden:Die bisherige Wahl ist gesperrt. Wähle einen zulässigen Startschutz.`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export function ruleConflict(fields: string[]) {
  return (
    $localize`:@@protection.conflicts:Diese Felder widersprechen den Vorgaben der Instanz.` +
    ' ' +
    fields.join(', ')
  );
}
