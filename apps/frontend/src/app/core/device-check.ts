import type { ProductFeedbackDeviceCheck as DeviceReport } from '@arsnova/shared-types';
import { isDocumentFullscreenEnterAvailable } from './document-fullscreen.util';

export type { DeviceReport };

function canStore(key: string): boolean {
  try {
    localStorage.setItem(key, '1');
    try {
      return localStorage.getItem(key) === '1';
    } finally {
      localStorage.removeItem(key);
    }
  } catch {
    return false;
  }
}

// A stalled open can still complete after the timeout. Keep cleanup handlers installed.
function checkDatabase(key: string): Promise<boolean | null> {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => resolve(null), 3000);
    const finish = (result: boolean | null) => {
      clearTimeout(timeout);
      resolve(result);
    };
    try {
      const factory = window.indexedDB;
      if (!factory) return finish(false);
      const request = factory.open(key);
      let verified = false;
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('probe');
        store.put('ok', 1);
        const read = store.get(1);
        read.onsuccess = () => {
          verified = read.result === 'ok';
        };
      };
      request.onerror = () => finish(false);
      request.onsuccess = () => {
        request.result.close();
        try {
          factory.deleteDatabase(key);
          finish(verified);
        } catch {
          finish(null);
        }
      };
    } catch {
      finish(false);
    }
  });
}

export async function checkDevice(): Promise<DeviceReport> {
  const key = 'arsnova-check-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  return {
    basics:
      typeof fetch === 'function' &&
      typeof AbortController === 'function' &&
      typeof CSS !== 'undefined' &&
      CSS.supports('display', 'grid') &&
      CSS.supports('display', 'flex'),
    live: typeof WebSocket === 'function',
    storage: canStore(key),
    copy: typeof navigator.clipboard?.writeText === 'function',
    fullscreen: isDocumentFullscreenEnterAvailable(document),
    download:
      typeof Blob === 'function' &&
      typeof URL.createObjectURL === 'function' &&
      'download' in document.createElement('a'),
    database: await checkDatabase(key),
  };
}
