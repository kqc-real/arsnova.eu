import { version as FALLBACK_APP_VERSION } from '../../package.json';

/** Stabile Releasekennung; Clientwert dient nur alten Deployments als Fallback. */
export function resolveAppVersion(clientVersion?: string | null): string {
  return (
    process.env['APP_VERSION']?.trim().slice(0, 64) ||
    process.env['GITHUB_SHA']?.trim().slice(0, 12) ||
    clientVersion?.trim().slice(0, 64) ||
    FALLBACK_APP_VERSION
  );
}

/** Release-Labels in Produktfeedback dürfen keine beliebigen Clienttexte enthalten. */
export function productFeedbackReleaseLabel(value?: string | null): string | undefined {
  const label = value?.trim();
  return label && /^(?:[a-f0-9]{7,64}|v?\d+\.\d+\.\d+(?:[-+][a-z0-9.+-]+)?)$/i.test(label)
    ? label
    : undefined;
}

export function resolveProductFeedbackAppVersion(clientVersion?: string): string {
  return (
    productFeedbackReleaseLabel(resolveAppVersion(productFeedbackReleaseLabel(clientVersion))) ??
    FALLBACK_APP_VERSION
  );
}
