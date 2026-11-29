import type { WordCloudWeightMetric } from '@arsnova/shared-types';

/** Explain the displayed snapshot's metric, rather than a pending UI selection. */
export function qaWordCloudReadingHint(metric: WordCloudWeightMetric): string {
  switch (metric) {
    case 'BEST':
      return $localize`:@@sessionQa.wordCloudHintBest:Für die Größe zählen der Anteil der Dafür-Stimmen und die Stimmenzahl.`;
    case 'CONTROVERSIAL':
      return $localize`:@@sessionQa.wordCloudHintControversial:Für die Größe zählen die Ausgewogenheit von Dafür- und Dagegen-Stimmen und die Zahl der abgegebenen Stimmen.`;
    case 'TIME':
      return $localize`:@@sessionQa.wordCloudHintTime:Je mehr Fragen einen Begriff enthalten, desto größer erscheint er.`;
    default:
      return $localize`:@@sessionQa.wordCloudHintTop:Fragen mit größerem Vorsprung der Dafür-Stimmen zählen stärker.`;
  }
}
