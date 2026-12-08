const memoryFallback: Record<string, string> = {};

function hasLocalStorage(): boolean {
  try {
    const key = '__ieum_test__';
    window.localStorage.setItem(key, '1');
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

const useNativeStorage = hasLocalStorage();

export const safeStore = {
  getItem(key: string): string | null {
    if (useNativeStorage) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return memoryFallback[key] ?? null;
      }
    }
    return memoryFallback[key] ?? null;
  },
  setItem(key: string, value: string): boolean {
    memoryFallback[key] = value;
    if (useNativeStorage) {
      try {
        window.localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    }
    return true;
  },
  removeItem(key: string): void {
    delete memoryFallback[key];
    if (useNativeStorage) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // ignore
      }
    }
  },
};

export function safeJsonParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function idbGetDirHandle(): Promise<FileSystemDirectoryHandle | null> {
  if (typeof indexedDB === 'undefined') return null;
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open('eumsermon-fs', 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('h');
      };
      req.onsuccess = () => {
        try {
          const getReq = req.result.transaction('h').objectStore('h').get('dir');
          getReq.onsuccess = () => resolve((getReq.result as FileSystemDirectoryHandle) || null);
          getReq.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function idbPutDirHandle(handle: FileSystemDirectoryHandle): void {
  if (typeof indexedDB === 'undefined') return;
  try {
    const req = indexedDB.open('eumsermon-fs', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('h');
    };
    req.onsuccess = () => {
      try {
        const tx = req.result.transaction('h', 'readwrite');
        tx.objectStore('h').put(handle, 'dir');
      } catch {
        // ignore
      }
    };
  } catch {
    // ignore
  }
}
