import type { QaSummaryFallbackReason } from '@arsnova/shared-types';

const SUMMARY_REASONS_WITHOUT_MODEL_DETAILS: ReadonlySet<QaSummaryFallbackReason> = new Set([
  'context_unavailable',
  'aborted',
  'permission_changed',
  'purged',
  'source_changed',
  'timeout',
]);

const SUMMARY_NOTICES_WITHOUT_MODEL_DETAILS = new Set([
  'Es gibt noch zu wenige sichtbare Fragen für eine Zusammenfassung.',
  'Es liegen keine Q&A-Quellen vor.',
  'Die Zusammenfassung hat zu lange gedauert.',
  'Die Zusammenfassung ist gerade nicht verfügbar.',
  'Die Zusammenfassung ist unsicher.',
  'Die Zusammenfassungsanfrage war ungültig.',
  'Aussagen ohne belegte Quelle wurden entfernt.',
  'Nur sichtbare Q&A-Fragen, keine Teilnehmendenbewertung.',
  'Lokale Kurzfassung.',
]);

export function isQaSummaryNoticeWithoutModelDetails(text: string): boolean {
  return SUMMARY_NOTICES_WITHOUT_MODEL_DETAILS.has(text.trim());
}

export function localizeQaSummaryFallbackReason(
  reason: QaSummaryFallbackReason,
  showPrivateInference = true,
): string | null {
  if (!showPrivateInference && !SUMMARY_REASONS_WITHOUT_MODEL_DETAILS.has(reason)) return null;
  switch (reason) {
    case 'adapter_incompatible':
      return $localize`:@@sessionHost.moderationSummaryFallbackAdapterIncompatible:Der verfügbare Dienst unterstützt die ausführliche Zusammenfassung nicht.`;
    case 'disabled':
      return $localize`:@@sessionHost.moderationSummaryFallbackDisabled:KI-Zusammenfassungen sind deaktiviert.`;
    case 'misconfigured':
      return $localize`:@@sessionHost.moderationSummaryFallbackMisconfigured:Der Dienst für KI-Zusammenfassungen ist nicht vollständig konfiguriert.`;
    case 'context_unavailable':
      return $localize`:@@sessionHost.moderationSummaryFallbackContextUnavailable:Die benötigten Beiträge und Ergebnisse waren nicht verfügbar.`;
    case 'aborted':
      return $localize`:@@sessionHost.moderationSummaryFallbackAborted:Die Zusammenfassung wurde abgebrochen.`;
    case 'permission_changed':
      return $localize`:@@sessionHost.moderationSummaryFallbackPermissionChanged:Die Berechtigung für die Zusammenfassung hat sich geändert.`;
    case 'purged':
      return $localize`:@@sessionHost.moderationSummaryFallbackPurged:Die Daten der Session wurden entfernt.`;
    case 'busy':
    case 'queue_full':
      return $localize`:@@sessionHost.moderationSummaryFallbackBusy:Der Dienst für KI-Zusammenfassungen ist gerade ausgelastet.`;
    case 'unavailable':
    case 'circuit_open':
      return $localize`:@@sessionHost.moderationSummaryFallbackUnavailable:Der Dienst für KI-Zusammenfassungen ist gerade nicht erreichbar.`;
    case 'source_changed':
      return $localize`:@@sessionHost.moderationSummaryFallbackSourceChanged:Die Daten haben sich seit der Anfrage geändert.`;
    case 'timeout':
      return localizeQaSummaryChromeLimitation('Die Zusammenfassung hat zu lange gedauert.');
    case 'invalid_response':
      return localizeQaSummaryChromeLimitation('Die Modellantwort war ungültig.');
    case 'no_packed_sources':
      return null;
  }
}

/** Canonical German chrome strings from the 8.9c summary backend/helper. */

export function localizeQaSummaryChromeLimitation(text: string): string {
  switch (text.trim()) {
    case 'Es gibt noch zu wenige sichtbare Fragen für eine Zusammenfassung.':
      return $localize`:@@sessionHost.moderationSummaryEmptySnapshot:Es gibt noch zu wenige sichtbare Fragen für eine Zusammenfassung.`;
    case 'Es liegen keine Q&A-Quellen vor.':
      return $localize`:@@sessionHost.moderationSummaryNoSources:Es liegen keine Q&A-Quellen vor.`;
    case 'Die Zusammenfassung hat zu lange gedauert.':
      return $localize`:@@sessionHost.moderationSummaryTimeout:Die Zusammenfassung hat zu lange gedauert.`;
    case 'Die Zusammenfassung ist gerade nicht verfügbar.':
      return $localize`:@@sessionHost.moderationSummaryFailed:Die Zusammenfassung ist gerade nicht verfügbar.`;
    case 'Die Zusammenfassung ist unsicher.':
      return $localize`:@@sessionHost.moderationSummaryUnreliable:Die Zusammenfassung ist unsicher.`;
    case 'Kein privater Inferenzserver konfiguriert.':
      return $localize`:@@sessionHost.moderationSummaryUnconfigured:Kein privater Inferenzserver konfiguriert.`;
    case 'Öffentliche SaaS-LLM-Endpunkte sind nicht zulässig.':
      return $localize`:@@sessionHost.moderationSummarySaasBlocked:Öffentliche SaaS-LLM-Endpunkte sind nicht zulässig.`;
    case 'Die Zusammenfassungsanfrage war ungültig.':
      return $localize`:@@sessionHost.moderationSummaryInvalidRequest:Die Anfrage für die Zusammenfassung war ungültig.`;
    case 'Die Modellantwort war zu groß.':
      return $localize`:@@sessionHost.moderationSummaryModelTooLarge:Die Modellantwort war zu groß.`;
    case 'Die Modellantwort war ungültig.':
      return $localize`:@@sessionHost.moderationSummaryModelInvalid:Die Modellantwort war ungültig.`;
    case 'Aussagen ohne belegte Quelle wurden entfernt.':
      return $localize`:@@sessionHost.moderationSummaryDroppedUnsourced:Aussagen ohne belegte Quelle wurden entfernt.`;
    case 'Nur sichtbare Q&A-Fragen, keine Teilnehmendenbewertung.':
      return $localize`:@@sessionHost.moderationSummaryVisibleOnly:Die Zusammenfassung berücksichtigt nur sichtbare Q&A-Fragen und bewertet keine Teilnehmenden.`;
    case 'Modell nicht rechtzeitig; lokale Kurzfassung.':
      return $localize`:@@sessionHost.moderationSummaryExtractiveTimeout:Das Modell hat nicht rechtzeitig geantwortet. Du siehst die lokal erstellte Kurzfassung.`;
    case 'Lokale Kurzfassung.':
      return $localize`:@@sessionHost.moderationSummaryExtractiveFallback:Lokale Kurzfassung.`;
    case 'Gemini hat zu lange gedauert.':
      return $localize`:@@sessionHost.moderationSummaryGeminiTimeout:Gemini hat zu lange gedauert.`;
    case 'Gemini ist gerade nicht erreichbar.':
      return $localize`:@@sessionHost.moderationSummaryGeminiUnavailable:Gemini ist gerade nicht erreichbar.`;
    case 'Gemini lieferte keinen Text.':
      return $localize`:@@sessionHost.moderationSummaryGeminiEmpty:Gemini lieferte keinen Text.`;
    case 'Gemini lieferte kein JSON-Objekt.':
      return $localize`:@@sessionHost.moderationSummaryGeminiInvalid:Gemini lieferte kein JSON-Objekt.`;
    case 'Gemini lieferte keine gültige JSON-Antwort.':
      return $localize`:@@sessionHost.moderationSummaryGeminiInvalidJson:Gemini lieferte keine gültige JSON-Antwort.`;
    case 'GEMINI_API_KEY fehlt für den Gemini-Modus.':
      return $localize`:@@sessionHost.moderationSummaryGeminiKeyMissing:GEMINI_API_KEY fehlt für den Gemini-Modus.`;
    case 'Gemini hat den API-Key abgelehnt.':
      return $localize`:@@sessionHost.moderationSummaryGeminiKeyRejected:Gemini hat den API-Key abgelehnt.`;
    case 'Gemini ist überlastet (Rate-Limit).':
      return $localize`:@@sessionHost.moderationSummaryGeminiRateLimit:Gemini ist überlastet (Rate-Limit).`;
    case 'Gemini hat die Anfrage abgelehnt.':
      return $localize`:@@sessionHost.moderationSummaryGeminiRejected:Gemini hat die Anfrage abgelehnt.`;
    default:
      if (text.startsWith('Gemini-Modell nicht verfügbar.')) {
        return $localize`:@@sessionHost.moderationSummaryGeminiModelMissing:Gemini-Modell nicht verfügbar.`;
      }
      return text;
  }
}
