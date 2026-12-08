import type {
  BibleDatabaseEntry,
  DataStoreState,
  IeumPack,
  MarksMap,
  PaneKind,
  RegisteredFileInfo,
  SermonItem,
} from '../types/bible';
import { safeJsonParse, safeStore } from './storage';

const DB_NAME = 'ieum-bible-local-v1';
const DB_VERSION = 1;

const STORE_BIBLE = 'bibleFiles';
const STORE_LEXICON = 'lexiconFiles';
const STORE_PACKS = 'packs';
const STORE_META = 'meta';

export interface PersistedBibleRecord {
  name: string;
  kind: PaneKind;
  table: string;
  rows: number;
  entry: BibleDatabaseEntry;
  updatedAt: string;
}

export interface PersistedLexiconRecord {
  name: string;
  kind: PaneKind;
  table: string;
  rows: number;
  map: Record<string, string>;
  updatedAt: string;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_BIBLE)) {
          db.createObjectStore(STORE_BIBLE, { keyPath: 'name' });
        }
        if (!db.objectStoreNames.contains(STORE_LEXICON)) {
          db.createObjectStore(STORE_LEXICON, { keyPath: 'name' });
        }
        if (!db.objectStoreNames.contains(STORE_PACKS)) {
          db.createObjectStore(STORE_PACKS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });
  return dbPromise;
}

function getAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

function getFromStore<T>(db: IDBDatabase, storeName: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function runWriteTx(
  db: IDBDatabase,
  storeNames: string | string[],
  fn: (tx: IDBTransaction) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');
    fn(tx);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function loadPersistedDataStore(): Promise<DataStoreState> {
  const db = await openDb();
  if (!db) return { bible: {}, lexicon: {}, files: [] };

  const [bibles, lexicons] = await Promise.all([
    getAllFromStore<PersistedBibleRecord>(db, STORE_BIBLE),
    getAllFromStore<PersistedLexiconRecord>(db, STORE_LEXICON),
  ]);

  const bible: Record<string, BibleDatabaseEntry> = {};
  const lexicon: Record<string, Record<string, string>> = {};
  const files: RegisteredFileInfo[] = [];

  for (const b of bibles) {
    bible[b.name] = b.entry;
    files.push({
      name: b.name,
      kind: b.kind,
      table: b.table || 'bible',
      rows: b.rows,
      source: 'local',
    });
  }

  for (const l of lexicons) {
    lexicon[l.name] = l.map;
    files.push({
      name: l.name,
      kind: l.kind || '원어사전',
      table: l.table || 'lexicon',
      rows: l.rows,
      source: 'local',
    });
  }

  return { bible, lexicon, files };
}

export async function savePersistedFiles(
  bibles: PersistedBibleRecord[],
  lexicons: PersistedLexiconRecord[]
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const stores: string[] = [];
  if (bibles.length) stores.push(STORE_BIBLE);
  if (lexicons.length) stores.push(STORE_LEXICON);
  if (!stores.length) return;

  await runWriteTx(db, stores, (tx) => {
    if (bibles.length) {
      const bs = tx.objectStore(STORE_BIBLE);
      for (const rec of bibles) bs.put(rec);
    }
    if (lexicons.length) {
      const ls = tx.objectStore(STORE_LEXICON);
      for (const rec of lexicons) ls.put(rec);
    }
  });
}

export async function deletePersistedFile(name: string, table: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const storeName = table === 'lexicon' ? STORE_LEXICON : STORE_BIBLE;
  await runWriteTx(db, storeName, (tx) => {
    tx.objectStore(storeName).delete(name);
  });
}

export async function clearPersistedDataStore(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await runWriteTx(db, [STORE_BIBLE, STORE_LEXICON], (tx) => {
    tx.objectStore(STORE_BIBLE).clear();
    tx.objectStore(STORE_LEXICON).clear();
  });
}

export async function loadPersistedPacks(): Promise<Record<string, IeumPack>> {
  const db = await openDb();
  const legacyRaw = safeStore.getItem('ieum.packs.v1');
  const legacy = safeJsonParse<Record<string, IeumPack>>(legacyRaw, {});

  if (!db) return legacy;

  const rows = await getAllFromStore<{ key: string; pack: IeumPack }>(db, STORE_PACKS);
  const map: Record<string, IeumPack> = {};
  for (const r of rows) {
    if (r?.key && r.pack) map[r.key] = r.pack;
  }

  // One-time migration from localStorage if IDB is empty and legacy has data
  if (Object.keys(map).length === 0 && Object.keys(legacy).length > 0) {
    await savePersistedPacks(legacy);
    safeStore.removeItem('ieum.packs.v1');
    return legacy;
  }

  return map;
}

export async function savePersistedPacks(packs: Record<string, IeumPack>): Promise<void> {
  const db = await openDb();
  if (!db) {
    safeStore.setItem('ieum.packs.v1', JSON.stringify(packs));
    return;
  }
  await runWriteTx(db, STORE_PACKS, (tx) => {
    const os = tx.objectStore(STORE_PACKS);
    os.clear();
    for (const [key, pack] of Object.entries(packs)) {
      os.put({ key, pack });
    }
  });
}

export async function loadPersistedSermons(): Promise<SermonItem[]> {
  const db = await openDb();
  const legacy = safeJsonParse<SermonItem[]>(safeStore.getItem('eumsermon'), []);
  const legacyArr = Array.isArray(legacy) ? legacy : [];
  if (!db) return legacyArr;

  const row = await getFromStore<{ id: string; value: SermonItem[] }>(db, STORE_META, 'sermons');
  if (row?.value && Array.isArray(row.value)) {
    return row.value;
  }
  if (legacyArr.length > 0) {
    await savePersistedSermons(legacyArr);
    return legacyArr;
  }
  return [];
}

export async function savePersistedSermons(sermons: SermonItem[]): Promise<void> {
  const db = await openDb();
  if (!db) {
    safeStore.setItem('eumsermon', JSON.stringify(sermons));
    return;
  }
  await runWriteTx(db, STORE_META, (tx) => {
    tx.objectStore(STORE_META).put({ id: 'sermons', value: sermons });
  });
}

export async function loadPersistedMarks(): Promise<MarksMap> {
  const db = await openDb();
  const legacy = safeJsonParse<MarksMap>(safeStore.getItem('eummarks'), {});
  if (!db) return legacy;

  const row = await getFromStore<{ id: string; value: MarksMap }>(db, STORE_META, 'marks');
  if (row?.value && typeof row.value === 'object') {
    return row.value;
  }
  if (Object.keys(legacy).length > 0) {
    await savePersistedMarks(legacy);
    return legacy;
  }
  return {};
}

export async function savePersistedMarks(marks: MarksMap): Promise<void> {
  const db = await openDb();
  if (!db) {
    safeStore.setItem('eummarks', JSON.stringify(marks));
    return;
  }
  await runWriteTx(db, STORE_META, (tx) => {
    tx.objectStore(STORE_META).put({ id: 'marks', value: marks });
  });
}

export async function estimateStorageUsage(): Promise<{
  usageBytes: number;
  quotaBytes: number;
} | null> {
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usageBytes: est.usage ?? 0,
        quotaBytes: est.quota ?? 0,
      };
    }
  } catch {
    // ignore
  }
  return null;
}
