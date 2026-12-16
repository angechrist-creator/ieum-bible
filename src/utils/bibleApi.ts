export interface ApocryphaBookPayload {
  slug: string;
  name: string;
  chapters: {
    chapter: number;
    verses: { verse: number; text: string; ko?: string }[];
  }[];
}

const apocPromiseCache = new Map<string, Promise<ApocryphaBookPayload>>();
const apocDataCache = new Map<string, ApocryphaBookPayload>();

export async function fetchApocryphaBook(slug: string): Promise<ApocryphaBookPayload> {
  const hit = apocDataCache.get(slug);
  if (hit) return hit;

  const pending = apocPromiseCache.get(slug);
  if (pending) return pending;

  const base = import.meta.env.BASE_URL || './';
  const url = `${base}data/apocrypha/${encodeURIComponent(slug)}.json`;

  const p = fetch(url)
    .then(async (res) => {
      if (!res.ok) throw new Error(`외경 데이터를 불러오지 못했습니다 (${res.status})`);
      const data = (await res.json()) as ApocryphaBookPayload;
      apocDataCache.set(slug, data);
      return data;
    })
    .finally(() => {
      apocPromiseCache.delete(slug);
    });

  apocPromiseCache.set(slug, p);
  return p;
}
