// Nur der nicht exportierbare Geräteschlüssel bleibt im Browserprofil.
// Die verschlüsselte Browser-Capability selbst gehört ausschließlich in den Tab.
async function deviceKey(): Promise<CryptoKey> {
  const candidate = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('arsnova-host-tab-key', 1);
    const timeout = setTimeout(() => reject(new Error('Host key unavailable')), 3000);
    open.onupgradeneeded = () => open.result.createObjectStore('keys');
    open.onerror = () => {
      clearTimeout(timeout);
      reject(open.error);
    };
    open.onsuccess = () => {
      const db = open.result;
      // Eine gemeinsame Schreibtransaktion verhindert verschiedene Schlüssel
      // bei gleichzeitigem ersten Start in zwei Tabs.
      const tx = db.transaction('keys', 'readwrite');
      const store = tx.objectStore('keys');
      const read = store.get('v1');
      read.onsuccess = () => {
        if (!read.result) store.add(candidate, 'v1');
      };
      tx.oncomplete = () => {
        clearTimeout(timeout);
        resolve(read.result ?? candidate);
      };
      tx.onabort = () => {
        clearTimeout(timeout);
        reject(tx.error);
      };
      db.close();
    };
  });
}

export async function sealHostAccess(context: string, value: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const additionalData = new TextEncoder().encode(context);
  const bytes = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData },
    await deviceKey(),
    new TextEncoder().encode(value),
  );
  return 'v1.' + btoa(String.fromCharCode(...iv, ...new Uint8Array(bytes)));
}

export async function openHostAccess(context: string, stored: string): Promise<string> {
  const bytes = Uint8Array.from(atob(stored.slice(3)), (c) => c.charCodeAt(0));
  const additionalData = new TextEncoder().encode(context);
  const decoded = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData },
    await deviceKey(),
    bytes.slice(12),
  );
  return new TextDecoder().decode(decoded);
}
