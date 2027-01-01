import {
  resolveInstanceName,
  resolveInstanceOrigin,
  type InstanceName,
} from '@arsnova/shared-types';

export function getInstanceOrigin(): string {
  const configuredUrl = globalThis.document
    ?.querySelector<HTMLMetaElement>('meta[name="arsnova-instance-url"]')
    ?.getAttribute('content');
  return resolveInstanceOrigin(configuredUrl || globalThis.location?.origin);
}

export function getInstanceName(): InstanceName {
  return resolveInstanceName(getInstanceOrigin());
}

export function isClickTestServer(name: InstanceName = getInstanceName()): boolean {
  return name === 'arsnova.click' || name === 'www.arsnova.click';
}

/** Füllt die Textmarke in gepflegten Ressourcen wie Legal-Markdown und Demo-Quiz. */
export function formatInstanceCopy(text: string, instanceOrigin = getInstanceOrigin()): string {
  return text
    .replaceAll('{{INSTANCE_ORIGIN}}', instanceOrigin)
    .replaceAll('{{INSTANCE_HOST}}', resolveInstanceName(instanceOrigin));
}
