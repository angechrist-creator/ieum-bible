import { Bibleinfo, BOOK_ID_BY_FULL } from '../data/bibleInfo';

export interface UnifiedEntity {
  id: string;
  type: string;
  name: string;
  display_name?: string;
  aliases?: string[];
  orig?: { hebrew?: string; aramaic?: string; greek?: string; translit?: string };
  note?: string;
  geo?: {
    lat?: number;
    lon?: number;
    label_at?: [number, number];
    extent?: [[number, number], [number, number]];
    feature_id?: string;
    precision?: string;
    modern?: string;
  };
  map_ids?: string[];
  fig_ids?: string[];
  confidence?: Record<string, string>;
  refs?: string[];
  ref_count?: number;
  genealogy?: {
    relations?: { type: string; person?: string; name?: string; ref?: string; note?: string }[];
    anchor_links?: {
      anchor: string;
      anchor_name?: string;
      link_kind?: string;
      generations?: number | null;
      summary?: string;
      path?: { id?: string; name: string; rel?: string; ref?: string }[];
      refs?: string[];
      note?: string;
    }[];
    lines?: string[];
    note?: string;
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type UnifiedAsset = Record<string, any> & {
  id: string;
  type: string;
  category?: string;
  title: string;
};

export interface UnifiedChapterPack {
  pack_id: string;
  book_id: string;
  chapter: number;
  /** verse(1-based) -> [title, assetIds[], highlight|null, entityIds[]?] */
  units: Record<string, [string, string[], number | null, string[]?]>;
  assets: Record<string, UnifiedAsset>;
}

export interface SharedPackRegistry {
  entities: Record<string, UnifiedEntity>;
  assets: Record<string, UnifiedAsset>;
}

export interface PackManifest {
  books: Record<string, number[]>;
  stats: {
    bookCount: number;
    chapterCount: number;
    canonicalEntities: number;
    sharedAssets: number;
    figureSvgs: number;
  };
}

const baseUrl = () => import.meta.env.BASE_URL || './';

let manifestCache: PackManifest | null = null;
let manifestPromise: Promise<PackManifest | null> | null = null;
let sharedCache: SharedPackRegistry | null = null;
let sharedPromise: Promise<SharedPackRegistry | null> | null = null;
const bookCache = new Map<string, Record<string, UnifiedChapterPack>>();
const bookPromises = new Map<string, Promise<Record<string, UnifiedChapterPack> | null>>();

export function getBookIdByIndex(bookIndex: number): string | null {
  const fullName = Bibleinfo.getFullBookName(bookIndex);
  return BOOK_ID_BY_FULL[fullName] || null;
}

export async function loadPackManifest(): Promise<PackManifest | null> {
  if (manifestCache) return manifestCache;
  if (manifestPromise) return manifestPromise;
  manifestPromise = fetch(`${baseUrl()}data/packs/manifest.json`)
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as PackManifest;
      manifestCache = data;
      return data;
    })
    .catch(() => null)
    .finally(() => {
      manifestPromise = null;
    });
  return manifestPromise;
}

export async function loadSharedRegistry(): Promise<SharedPackRegistry | null> {
  if (sharedCache) return sharedCache;
  if (sharedPromise) return sharedPromise;
  sharedPromise = fetch(`${baseUrl()}data/packs/shared.json`)
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as SharedPackRegistry;
      sharedCache = data;
      return data;
    })
    .catch(() => null)
    .finally(() => {
      sharedPromise = null;
    });
  return sharedPromise;
}

export async function loadBookPacks(
  bookId: string
): Promise<Record<string, UnifiedChapterPack> | null> {
  const hit = bookCache.get(bookId);
  if (hit) return hit;

  const manifest = await loadPackManifest();
  if (manifest && !manifest.books[bookId]) return null;

  const pending = bookPromises.get(bookId);
  if (pending) return pending;

  const p = fetch(`${baseUrl()}data/packs/${encodeURIComponent(bookId)}.json`)
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as Record<string, UnifiedChapterPack>;
      bookCache.set(bookId, data);
      return data;
    })
    .catch(() => null)
    .finally(() => {
      bookPromises.delete(bookId);
    });
  bookPromises.set(bookId, p);
  return p;
}

export function getCachedSharedRegistry(): SharedPackRegistry | null {
  return sharedCache;
}

export function getCachedChapterPack(
  bookIndex: number,
  chapIndex: number
): UnifiedChapterPack | null {
  const bookId = getBookIdByIndex(bookIndex);
  if (!bookId) return null;
  const book = bookCache.get(bookId);
  if (!book) return null;
  return book[String(chapIndex + 1)] || null;
}
