import { useEffect, useMemo, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import type { AppSettings } from '../types/bible';
import { fetchApocryphaBook, type ApocryphaBookPayload } from '../utils/bibleApi';

interface ApocryphaBookMeta {
  slug: string;
  ko: string;
  en: string;
  group: 'deutero' | 'pseudep';
}

const APOCRYPHA_BOOKS: ApocryphaBookMeta[] = [
  { slug: 'book-of-tobit', ko: '토비트', en: 'Tobit', group: 'deutero' },
  { slug: 'book-of-judith', ko: '유딧', en: 'Judith', group: 'deutero' },
  { slug: 'wisdom-of-solomon', ko: '솔로몬의 지혜', en: 'Wisdom of Solomon', group: 'deutero' },
  { slug: 'book-of-sirach', ko: '집회서 (시라크)', en: 'Sirach / Ecclesiasticus', group: 'deutero' },
  { slug: '1-baruch', ko: '바룩', en: 'Baruch', group: 'deutero' },
  { slug: '1-maccabees', ko: '마카베오상', en: '1 Maccabees', group: 'deutero' },
  { slug: '2-maccabees', ko: '마카베오하', en: '2 Maccabees', group: 'deutero' },
  { slug: '1-esdras', ko: '에스드라상', en: '1 Esdras', group: 'deutero' },
  { slug: '2-esdras', ko: '에스드라하', en: '2 Esdras', group: 'deutero' },
  { slug: 'greek-esther', ko: '그리스어 에스더', en: 'Greek Esther', group: 'deutero' },
  { slug: 'prayer-of-manasseh', ko: '므낫세의 기도', en: 'Prayer of Manasseh', group: 'deutero' },
  { slug: 'susanna', ko: '수산나', en: 'Susanna', group: 'deutero' },
  { slug: 'bel-and-the-dragon', ko: '벨과 용', en: 'Bel and the Dragon', group: 'deutero' },
  { slug: 'azar', ko: '아자랴의 기도 (세 젊은이의 노래)', en: 'Prayer of Azariah', group: 'deutero' },
  { slug: '1-enoch', ko: '에녹 1서', en: '1 Enoch', group: 'pseudep' },
  { slug: 'book-of-jubilees', ko: '희년서', en: 'Jubilees', group: 'pseudep' },
  { slug: 'book-of-jasher', ko: '야살의 책', en: 'Book of Jasher', group: 'pseudep' },
  { slug: 'psalms-of-solomon', ko: '솔로몬의 시편', en: 'Psalms of Solomon', group: 'pseudep' },
];

interface ApocryphaStageProps {
  settings: AppSettings;
  onNotify: (msg: string, kind?: 'info' | 'warn') => void;
}

export function ApocryphaStage({ settings, onNotify }: ApocryphaStageProps) {
  const [selectedSlug, setSelectedSlug] = useState<string>(APOCRYPHA_BOOKS[0].slug);
  const [chapterNum, setChapterNum] = useState<number>(1);
  const [bookData, setBookData] = useState<ApocryphaBookPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [query, setQuery] = useState<string>('');
  const [langMode, setLangMode] = useState<'both' | 'ko' | 'en'>('both');

  const meta = useMemo(
    () => APOCRYPHA_BOOKS.find((b) => b.slug === selectedSlug) || APOCRYPHA_BOOKS[0],
    [selectedSlug]
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    setBookData(null);
    fetchApocryphaBook(selectedSlug)
      .then((data) => {
        if (!active) return;
        setBookData(data);
        setChapterNum((prev) => {
          const hasChap = data.chapters.some((c) => c.chapter === prev);
          return hasChap ? prev : data.chapters[0]?.chapter || 1;
        });
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : '외경 데이터를 불러오지 못했습니다.';
        setErrorMsg(msg);
        onNotify(msg, 'warn');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSlug, retryTick, onNotify]);

  const currentChapter = useMemo(
    () => bookData?.chapters.find((c) => c.chapter === chapterNum) || bookData?.chapters[0] || null,
    [bookData, chapterNum]
  );

  const searchHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !bookData) return null;
    const list: { chapter: number; verse: number; text: string; ko?: string }[] = [];
    for (const ch of bookData.chapters) {
      for (const v of ch.verses) {
        const hitEn = v.text.toLowerCase().includes(q);
        const hitKo = (v.ko || '').toLowerCase().includes(q);
        if (hitEn || hitKo) {
          list.push({ chapter: ch.chapter, verse: v.verse, text: v.text, ko: v.ko });
        }
      }
    }
    return list;
  }, [bookData, query]);

  const deuteroList = APOCRYPHA_BOOKS.filter((b) => b.group === 'deutero');
  const pseudepList = APOCRYPHA_BOOKS.filter((b) => b.group === 'pseudep');

  const chapIdx = bookData ? bookData.chapters.findIndex((c) => c.chapter === currentChapter?.chapter) : -1;

  return (
    <main className="flex min-h-0 flex-1 overflow-hidden bg-[var(--night)] p-2 gap-2">
      {/* Book & Chapter Navigation Sidebar */}
      <aside className="flex w-64 shrink-0 flex-col overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--paper)] shadow-xs">
        <div className="shrink-0 border-b border-[var(--line)] bg-[var(--navy)] px-3 py-2 text-white">
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <BookOpen className="h-3.5 w-3.5 text-[var(--gold)]" />
            <span>구약 외경 · 제2경전 (18권)</span>
          </div>
          <p className="mt-0.5 text-[10.5px] text-white/75">
            앱 내장 영·한 대조본 (오프라인 · 서버 불필요)
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2 space-y-3">
          <div>
            <div className="px-1.5 pb-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--gold)]">
              제2경전 · 구약 외경 (14권)
            </div>
            <div className="space-y-0.5">
              {deuteroList.map((b) => {
                const on = b.slug === selectedSlug;
                return (
                  <button
                    key={b.slug}
                    type="button"
                    onClick={() => {
                      setSelectedSlug(b.slug);
                      setChapterNum(1);
                      setQuery('');
                    }}
                    className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                      on
                        ? 'bg-[var(--navy)] font-bold text-white'
                        : 'text-[var(--ink)] hover:bg-[var(--night-2)]'
                    }`}
                  >
                    <span className="truncate">{b.ko}</span>
                    <span className={`ml-1 shrink-0 text-[10px] ${on ? 'text-white/75' : 'text-[var(--ink-soft)]'}`}>
                      {b.en}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-[var(--line-soft)] pt-2">
            <div className="px-1.5 pb-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--blue)]">
              초기 유대 · 위경 문헌 (4권)
            </div>
            <div className="space-y-0.5">
              {pseudepList.map((b) => {
                const on = b.slug === selectedSlug;
                return (
                  <button
                    key={b.slug}
                    type="button"
                    onClick={() => {
                      setSelectedSlug(b.slug);
                      setChapterNum(1);
                      setQuery('');
                    }}
                    className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                      on
                        ? 'bg-[var(--navy)] font-bold text-white'
                        : 'text-[var(--ink)] hover:bg-[var(--night-2)]'
                    }`}
                  >
                    <span className="truncate">{b.ko}</span>
                    <span className={`ml-1 shrink-0 text-[10px] ${on ? 'text-white/75' : 'text-[var(--ink-soft)]'}`}>
                      {b.en}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Reader Area */}
      <section
        style={{ backgroundColor: settings.BackColor1 || '#FBF8F0' }}
        className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-[var(--line)] shadow-xs"
      >
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--paper)] px-3.5 py-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-[var(--navy)]">
              {meta.ko} <span className="font-normal text-xs text-[var(--ink-soft)]">({meta.en})</span>
            </h2>
            {bookData && (
              <div className="flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--card)] px-1 py-0.5">
                <button
                  type="button"
                  disabled={chapIdx <= 0}
                  onClick={() => {
                    if (bookData && chapIdx > 0) {
                      setChapterNum(bookData.chapters[chapIdx - 1].chapter);
                    }
                  }}
                  title="이전 장"
                  className="rounded p-0.5 text-[var(--navy)] disabled:opacity-30 hover:bg-[var(--night-2)]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <select
                  aria-label="외경 장 선택"
                  value={currentChapter?.chapter ?? chapterNum}
                  onChange={(e) => {
                    setChapterNum(Number(e.target.value));
                    setQuery('');
                  }}
                  className="bg-transparent px-1 text-xs font-semibold text-[var(--navy)]"
                >
                  {bookData.chapters.map((c) => (
                    <option key={c.chapter} value={c.chapter}>
                      {c.chapter}장 ({c.verses.length}절)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!bookData || chapIdx < 0 || chapIdx >= bookData.chapters.length - 1}
                  onClick={() => {
                    if (bookData && chapIdx >= 0 && chapIdx < bookData.chapters.length - 1) {
                      setChapterNum(bookData.chapters[chapIdx + 1].chapter);
                    }
                  }}
                  title="다음 장"
                  className="rounded p-0.5 text-[var(--navy)] disabled:opacity-30 hover:bg-[var(--night-2)]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-md border border-[var(--line)] bg-[var(--card)] p-0.5 text-[11px] font-semibold">
              {(
                [
                  ['both', '영·한 대조'],
                  ['ko', '한글만'],
                  ['en', '영문만'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setLangMode(mode)}
                  className={`rounded px-2 py-0.5 transition-colors ${
                    langMode === mode
                      ? 'bg-[var(--navy)] text-white'
                      : 'text-[var(--ink-soft)] hover:text-[var(--navy)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[var(--ink-soft)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`${meta.ko} 검색 (한글·영문)`}
                className="w-52 rounded-md border border-[var(--line)] bg-[var(--card)] py-1 pl-7 pr-6 text-xs text-[var(--ink)] placeholder:text-[var(--ink-soft)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-1.5 text-[var(--ink-soft)] hover:text-[var(--navy)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex h-full items-center justify-center text-xs font-semibold text-[var(--gold)]">
              {meta.ko} 본문을 불러오는 중...
            </div>
          ) : errorMsg ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-[var(--danger)]">
              <p>{errorMsg}</p>
              <button
                type="button"
                onClick={() => setRetryTick((t) => t + 1)}
                className="rounded-md border border-[var(--line)] bg-[var(--card)] px-3 py-1 font-semibold text-[var(--navy)] hover:bg-[var(--night-2)]"
              >
                다시 시도
              </button>
            </div>
          ) : searchHits ? (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--navy)]">
                검색 결과: {searchHits.length}절
              </div>
              {searchHits.length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">일치하는 구절이 없습니다.</p>
              ) : (
                searchHits.slice(0, 300).map((h) => (
                  <button
                    key={`${h.chapter}:${h.verse}`}
                    type="button"
                    onClick={() => {
                      setChapterNum(h.chapter);
                      setQuery('');
                    }}
                    style={{ fontSize: `${settings.FontSize}pt`, lineHeight: settings.LineHeight }}
                    className="block w-full rounded-md border border-[var(--line-soft)] bg-[var(--card)] px-3 py-2 text-left hover:border-[var(--gold)]"
                  >
                    <div className="flex items-baseline gap-2">
                      <span className="shrink-0 font-sans text-xs font-bold text-[var(--blue)]">
                        {meta.ko} {h.chapter}:{h.verse}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        {langMode !== 'ko' && (
                          <div className="font-body-dynamic text-[var(--ink)]">{h.text}</div>
                        )}
                        {langMode !== 'en' && h.ko && (
                          <div
                            className={`font-body-dynamic ${
                              langMode === 'both'
                                ? 'text-[0.95em] text-[var(--navy)]'
                                : 'text-[var(--ink)]'
                            }`}
                          >
                            {h.ko}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : currentChapter ? (
            <div className="mx-auto max-w-4xl space-y-2.5">
              {currentChapter.verses.map((v) => (
                <div
                  key={v.verse}
                  style={{
                    fontSize: `${settings.FontSize}pt`,
                    lineHeight: settings.LineHeight,
                  }}
                  className="rounded-md border-b border-[var(--line-soft)]/60 px-2.5 py-2 last:border-b-0 hover:bg-black/[0.03]"
                >
                  {langMode !== 'ko' && (
                    <div>
                      <span className="mr-2 font-sans text-[0.85em] font-bold text-[var(--blue)] tabular-nums">
                        ({v.verse})
                      </span>
                      <span className="font-body-dynamic text-[var(--ink)]">{v.text}</span>
                    </div>
                  )}
                  {langMode !== 'en' && v.ko && (
                    <div
                      className={
                        langMode === 'both'
                          ? 'mt-1.5 border-l-2 border-[var(--gold)]/60 pl-3 font-body-dynamic text-[0.96em] text-[var(--navy)]'
                          : 'font-body-dynamic text-[var(--ink)]'
                      }
                    >
                      {langMode === 'ko' && (
                        <span className="mr-2 font-sans text-[0.85em] font-bold text-[var(--blue)] tabular-nums">
                          ({v.verse})
                        </span>
                      )}
                      <span>{v.ko}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
