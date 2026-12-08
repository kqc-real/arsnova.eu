import {
  QA_COMMON_LABELS,
  QA_LABEL_CATALOG,
  type QaContributionLabel,
  type QaContributionLabelDTO,
  type QaLabelCatalogProfile,
  type QaLabelSelection,
} from '@arsnova/shared-types';

export const QA_LABEL_PROFILE_OPTIONS = [
  { key: 'general', label: $localize`:@@sessionQa.profileGeneral:Allgemein` },
  { key: 'teaching', label: $localize`:@@sessionQa.profileTeaching:Lehre` },
  { key: 'talk', label: $localize`:@@sessionQa.profileTalk:Vortrag` },
  { key: 'workshop', label: $localize`:@@sessionQa.profileWorkshop:Workshop` },
  { key: 'seminar', label: $localize`:@@sessionQa.profileSeminar:Seminar` },
  { key: 'webinar', label: $localize`:@@sessionQa.profileWebinar:Webinar` },
  { key: 'conference', label: $localize`:@@sessionQa.profileConference:Konferenz` },
  { key: 'panel', label: $localize`:@@sessionQa.profilePanel:Panel` },
] as const satisfies readonly { key: QaLabelCatalogProfile; label: string }[];

const labelNames: Readonly<Record<QaContributionLabel, string>> = {
  aufgabenklaerung: $localize`:@@sessionQa.workshopClarification:Aufgabenklärung`,
  bearbeitungszeit: $localize`:@@sessionQa.workshopWorkingTime:Mehr Bearbeitungszeit`,
  teilnahme_blockiert: $localize`:@@sessionQa.workshopParticipationBlocked:Teilnahme blockiert`,
  nachfrage: $localize`:@@sessionQa.panelFollowUp:Nachfrage`,
  belegfrage: $localize`:@@sessionQa.panelEvidence:Belegfrage`,
  gegenposition: $localize`:@@sessionQa.panelCounterpoint:Gegenposition`,
  praxisfrage: $localize`:@@sessionQa.panelPractice:Praxisfrage`,
  inhalt: $localize`:@@sessionQa.labelSubject:Inhaltliche Frage`,
  ablauf: $localize`:@@sessionQa.labelProcess:Ablauf und Organisation`,
  technik: $localize`:@@sessionQa.labelTechnology:Technische Hilfe`,
  barrierefreiheit: $localize`:@@sessionQa.labelAccessibility:Barrierefreiheit`,
  klaerungsbedarf: $localize`:@@sessionQa.labelClarification:Verständnisfrage`,
  wiederholung: $localize`:@@sessionQa.labelRecap:Bitte um Wiederholung`,
  tempo: $localize`:@@sessionQa.labelPace:Tempo`,
  materialfehler: $localize`:@@sessionQa.labelMaterialError:Möglicher Materialfehler`,
  pruefung: $localize`:@@sessionQa.labelAssessment:Prüfungsfrage`,
  vertiefungsfrage: $localize`:@@sessionQa.labelInDepth:Vertiefungsfrage`,
  folien: $localize`:@@sessionQa.labelSlides:Folien und Material`,
  feedback_erbeten: $localize`:@@sessionQa.labelFeedback:Feedback erbeten`,
  methodenfrage: $localize`:@@sessionQa.labelMethod:Methodenfrage`,
  ergebnis: $localize`:@@sessionQa.labelResult:Ergebnis teilen`,
  thesenbeitrag: $localize`:@@sessionQa.labelThesis:These zur Diskussion`,
  diskussionsimpuls: $localize`:@@sessionQa.labelDiscussion:Diskussionsimpuls`,
  zugang: $localize`:@@sessionQa.labelAccess:Zugang und Anmeldung`,
  audio_video: $localize`:@@sessionQa.labelAudioVideo:Ton und Bild`,
  aufzeichnung: $localize`:@@sessionQa.labelRecording:Aufzeichnung`,
  programm: $localize`:@@sessionQa.labelProgramme:Programmfrage`,
  raumwechsel: $localize`:@@sessionQa.labelRoom:Raum und Orientierung`,
  austausch: $localize`:@@sessionQa.labelNetworking:Vernetzung und Austausch`,
  frage_an_alle: $localize`:@@sessionQa.labelQuestionForAll:Frage an alle auf dem Panel`,
  perspektive: $localize`:@@sessionQa.labelPerspective:Fehlende Perspektive`,
};

type QaLabelOption<Key extends QaLabelKey> = { key: Key; label: string; value: QaLabelSelection };

export function qaLabelOptions(
  profile: QaLabelCatalogProfile,
): QaLabelOption<QaContributionLabel>[] {
  return QA_LABEL_CATALOG[profile].map((key) => ({
    key,
    label: labelNames[key],
    value: { label: key },
  }));
}

export type QaLabelKey = QaContributionLabel | `custom:${string}`;

export function qaSelectedLabelKey(value: QaLabelSelection | undefined): QaLabelKey | null {
  return value?.customLabel ? `custom:${value.customLabel}` : (value?.label ?? null);
}

export function qaCustomLabelOptions(
  labels: readonly string[],
  compare: (left: string, right: string) => number,
): QaLabelOption<`custom:${string}`>[] {
  return [...labels].sort(compare).map((label) => ({
    key: `custom:${label}` as const,
    label,
    value: { label: null, customLabel: label },
  }));
}

const commonLabelKeys: ReadonlySet<QaContributionLabel> = new Set(QA_COMMON_LABELS);

export function qaLabelMenuGroups(
  profile: QaLabelCatalogProfile,
  compare: (left: string, right: string) => number,
  customLabels: readonly string[] = [],
) {
  const options = qaLabelOptions(profile).sort((left, right) => compare(left.label, right.label));
  return [
    ...(customLabels.length
      ? [
          {
            key: 'custom',
            title: $localize`:@@sessionQa.customLabelGroup:Labels des Hosts`,
            options: qaCustomLabelOptions(customLabels, compare),
          },
        ]
      : []),
    {
      key: 'format',
      options: options.filter(({ key }) => !commonLabelKeys.has(key)),
    },
    {
      key: 'common',
      title: $localize`:@@sessionQa.labelCatalogCommonGroup:Allgemeine Anliegen`,
      options: options.filter(({ key }) => commonLabelKeys.has(key)),
    },
  ];
}

export function qaLabelProfileText(profile: QaLabelCatalogProfile): string | undefined {
  return QA_LABEL_PROFILE_OPTIONS.find(({ key }) => key === profile)?.label;
}

export function qaContributionLabelText(
  value: QaContributionLabelDTO | undefined,
  showPrivateInference: boolean,
): string | undefined {
  if (value?.customLabel) return value.customLabel;
  if (!value?.label) return undefined;
  const label = labelNames[value.label];
  return showPrivateInference && value.assignedByAi
    ? $localize`:@@sessionQa.aiAssignedLabel:${label}:label: (KI)`
    : label;
}

export function qaRemoveLabelAria(label: string): string {
  return $localize`:@@sessionQa.removeNamedLabelAria:Label ${label}:label: entfernen`;
}
