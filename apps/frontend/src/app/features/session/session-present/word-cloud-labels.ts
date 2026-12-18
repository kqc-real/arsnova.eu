import type { WordCloudWeightMetric } from '@arsnova/shared-types';

/** Explain the displayed snapshot's metric, rather than a pending UI selection. */
export function qaWordCloudReadingHint(
  metric: WordCloudWeightMetric,
  showPrivateInference = false,
): string {
  switch (metric) {
    case 'BEST':
      return showPrivateInference
        ? $localize`:@@sessionQa.wordCloudHintBest:Fragen mit hoher Zustimmung und vielen Stimmen können ein Wort oder Thema größer erscheinen lassen.`
        : $localize`:@@sessionQa.wordCloudHintBest.withoutInference:Hohe Zustimmung und viele Stimmen können einen Eintrag größer erscheinen lassen.`;
    case 'CONTROVERSIAL':
      return showPrivateInference
        ? $localize`:@@sessionQa.wordCloudHintControversial:Fragen mit ähnlich vielen Dafür- und Dagegen-Stimmen können ein Wort oder Thema größer erscheinen lassen. Auch die Zahl der Stimmen spielt eine Rolle.`
        : $localize`:@@sessionQa.wordCloudHintControversial.withoutInference:Ein Eintrag kann größer erscheinen, wenn es ungefähr gleich viele Stimmen dafür und dagegen gibt.`;
    case 'TIME':
      return $localize`:@@sessionQa.wordCloudHintTime:Je mehr Fragen einen Begriff enthalten, desto größer erscheint er.`;
    default:
      return showPrivateInference
        ? $localize`:@@sessionQa.wordCloudHintTop:Je größer der Vorsprung der Dafür-Stimmen, desto größer kann ein Wort oder Thema erscheinen.`
        : $localize`:@@sessionQa.wordCloudHintTop.withoutInference:Ein größerer Vorsprung der Dafür-Stimmen kann zu einem größeren Eintrag führen.`;
  }
}

export function qaWordCloudDisplaySizeLabel(metric: WordCloudWeightMetric): string {
  switch (metric) {
    case 'BEST':
      return $localize`:@@wordCloud.sizeAgreement:Größe nach Zustimmung`;
    case 'CONTROVERSIAL':
      return $localize`:@@wordCloud.sizeSplitVotes:Größe nach geteilten Stimmen`;
    case 'TIME':
      return $localize`:@@wordCloud.sizeFrequency:Größe nach Häufigkeit`;
    default:
      return $localize`:@@wordCloud.sizeVoteBalance:Größe nach Stimmensaldo`;
  }
}
