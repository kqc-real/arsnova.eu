import { InstanceCreateGrantSchema, type InstanceCreateGrant } from '@arsnova/shared-types';

const STORAGE_KEY = 'arsnova-instance-create-grant';
let grant: InstanceCreateGrant | null | undefined;

export function getInstanceCreateGrant(): InstanceCreateGrant | null {
  if (grant === undefined) {
    grant = null;
    try {
      const saved = globalThis.window?.sessionStorage.getItem(STORAGE_KEY);
      if (saved) grant = InstanceCreateGrantSchema.safeParse(JSON.parse(saved)).data ?? null;
    } catch {
      // Zugriff auf sessionStorage kann in diesem Browser gesperrt sein.
    }
  }
  if (grant && Date.parse(grant.expiresAt) <= Date.now()) setInstanceCreateGrant(null);
  return grant ?? null;
}

export function setInstanceCreateGrant(value: InstanceCreateGrant | null): void {
  grant = value;
  try {
    const storage = globalThis.window?.sessionStorage;
    if (value) storage?.setItem(STORAGE_KEY, JSON.stringify(value));
    else storage?.removeItem(STORAGE_KEY);
  } catch {
    // Die Freigabe bleibt im Speicher des Tabs nutzbar.
  }
}
