import type { WordCloudWeightMetric } from '@arsnova/shared-types';

/** Explain the displayed snapshot's metric, rather than a pending UI selection. */
export function qaWordCloudReadingHint(metric: WordCloudWeightMetric): string {
  switch (metric) {
    case 'BEST':
      return $localize`:@@sessionQa.wordCloudHintBest:Ein höherer Dafür-Anteil und mehr Stimmen können das Gewicht erhöhen.`;
    case 'CONTROVERSIAL':
      return $localize`:@@sessionQa.wordCloudHintControversial:Eine ausgewogenere Stimmverteilung und mehr Stimmen können das Gewicht erhöhen.`;
    case 'TIME':
      return $localize`:@@sessionQa.wordCloudHintTime:Je mehr Fragen einen Begriff enthalten, desto größer erscheint er.`;
    default:
      return $localize`:@@sessionQa.wordCloudHintTop:Fragen mit größerem Vorsprung der Dafür-Stimmen zählen stärker.`;
  }
}
