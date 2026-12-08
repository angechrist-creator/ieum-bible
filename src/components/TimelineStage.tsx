import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  ListOrdered,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { Bibleinfo } from '../data/bibleInfo';
import { TIMELINE_ERAS, TIMELINE_EVENTS } from '../data/timelineData';

const TIMELINE_EMBED_URL = 'https://bible-is-fact.vercel.app/';
const CHRONICLE_JSON_PATH = `${import.meta.env.BASE_URL || './'}data/chronicle.json`;
const CHRONICLE_PAGE_SIZE = 100;

type TimelineView = 'fact' | 'chronicle' | 'summary';

interface ChronicleRow {
  num: string;
  group: string;
  era: string;
  topic: string;
  item: string;
  year: string;
  scripture: string;
  desc: string;
  searchBlob: string;
  verseRef: { book: number; chapter: number; verse: number } | null;
}

interface ChronicleDataset {
  rows: ChronicleRow[];
  groups: { name: string; count: number }[];
  eras: { name: string; count: number }[];
}

let chronicleCache: ChronicleDataset | null = null;
let chroniclePromise: Promise<ChronicleDataset> | null = null;

function parseFirstVerseRef(
  raw: string
): { book: number; chapter: number; verse: number } | null {
  const s = raw.trim();
  if (!s) return null;
  const m = s.match(/^([가-힣]+)\s*(\d+)(?:\s*[:：]\s*(\d+))?/);
  if (!m) return null;

  const bookName = m[1];
  let book = Bibleinfo.short.indexOf(bookName);
  if (book < 0) book = Bibleinfo.full.indexOf(bookName);
  if (book < 0) book = Bibleinfo.full.findIndex((f) => f.startsWith(bookName));
  if (book < 0) return null;

  const maxCh = Bibleinfo.getChapterNumber(book);
  const ch = Math.max(0, Math.min(maxCh - 1, Number(m[2]) - 1));
  const maxV = Bibleinfo.getVerseNumber(book, ch);
  const v = m[3] ? Math.max(0, Math.min(maxV - 1, Number(m[3]) - 1)) : 0;
  return { book, chapter: ch, verse: v };
}

async function loadChronicleDataset(): Promise<ChronicleDataset> {
  if (chronicleCache) return chronicleCache;
  if (chroniclePromise) return chroniclePromise;

  chroniclePromise = (async () => {
    const res = await fetch(CHRONICLE_JSON_PATH);
    if (!res.ok) {
      throw new Error(`성경사건연대기 자료를 불러오지 못했습니다 (${res.status})`);
    }
    const rawRows = (await res.json()) as [string, string, string, string, string, string, string, string][];

    const rows: ChronicleRow[] = [];
    const groupCounts = new Map<string, number>();
    const eraCounts = new Map<string, number>();

    for (const r of rawRows) {
      if (!Array.isArray(r) || r.length < 8) continue;
      const [num, group, era, topic, item, year, scripture, desc] = r;

      if (group) groupCounts.set(group, (groupCounts.get(group) || 0) + 1);
      if (era) eraCounts.set(era, (eraCounts.get(era) || 0) + 1);

      rows.push({
        num,
        group,
        era,
        topic,
        item,
        year,
        scripture,
        desc,
        searchBlob: `${num} ${group} ${era} ${topic} ${item} ${year} ${scripture} ${desc}`.toLowerCase(),
        verseRef: parseFirstVerseRef(scripture),
      });
    }

    const dataset: ChronicleDataset = {
      rows,
      groups: Array.from(groupCounts.entries()).map(([name, count]) => ({ name, count })),
      eras: Array.from(eraCounts.entries()).map(([name, count]) => ({ name, count })),
    };
    chronicleCache = dataset;
    return dataset;
  })().catch((err) => {
    chroniclePromise = null;
    throw err;
  });

  return chroniclePromise;
}

interface TimelineStageProps {
  onJumpToVerse: (bookIndex: number, chapter: number, verse: number) => void;
}

export function TimelineStage({ onJumpToVerse }: TimelineStageProps) {
  const [view, setView] = useState<TimelineView>('fact');
  const [iframeKey, setIframeKey] = useState(0);

  // Chronicle (2,020 OT events) state
  const [chronicle, setChronicle] = useState<ChronicleDataset | null>(() => chronicleCache);
  const [chronicleLoading, setChronicleLoading] = useState(false);
  const [chronicleError, setChronicleError] = useState('');
  const [cQuery, setCQuery] = useState('');
  const [cGroup, setCGroup] = useState('전체');
  const [cEra, setCEra] = useState('전체');
  const [cPage, setCPage] = useState(0);

  // Curated summary state
  const [selectedEra, setSelectedEra] = useState<string>('전체');
  const [testament, setTestament] = useState<'ALL' | 'OT' | 'NT'>('ALL');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (view !== 'chronicle' || chronicle) return;
    let cancelled = false;
    setChronicleLoading(true);
    setChronicleError('');
    loadChronicleDataset()
      .then((data) => {
        if (!cancelled) setChronicle(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setChronicleError(
            err instanceof Error ? err.message : '성경사건연대기 불러오기에 실패했습니다.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setChronicleLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [view, chronicle]);

  const chronicleFiltered = useMemo(() => {
    if (!chronicle) return [];
    const tokens = cQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return chronicle.rows.filter((r) => {
      if (cGroup !== '전체' && r.group !== cGroup) return false;
      if (cEra !== '전체' && r.era !== cEra) return false;
      if (tokens.length === 0) return true;
      return tokens.every((tok) => r.searchBlob.includes(tok));
    });
  }, [chronicle, cQuery, cGroup, cEra]);

  const chronicleTotalPages = Math.max(
    1,
    Math.ceil(chronicleFiltered.length / CHRONICLE_PAGE_SIZE)
  );
  const chronicleSafePage = Math.min(cPage, chronicleTotalPages - 1);
  const chroniclePagedRows = useMemo(
    () =>
      chronicleFiltered.slice(
        chronicleSafePage * CHRONICLE_PAGE_SIZE,
        (chronicleSafePage + 1) * CHRONICLE_PAGE_SIZE
      ),
    [chronicleFiltered, chronicleSafePage]
  );

  const summaryFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TIMELINE_EVENTS.filter((ev) => {
      if (selectedEra !== '전체' && ev.era !== selectedEra) return false;
      if (testament !== 'ALL' && ev.testament !== testament) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.summary.toLowerCase().includes(q) ||
        ev.figures.some((f) => f.toLowerCase().includes(q)) ||
        ev.refLabel.toLowerCase().includes(q)
      );
    });
  }, [selectedEra, testament, query]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--night)]">
      {/* Compact Sub-View Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--paper)] px-4 py-2 text-xs print:hidden">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setView('fact')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1 font-semibold transition-colors ${
              view === 'fact'
                ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                : 'border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)] hover:text-[var(--navy)]'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>성경 타임라인</span>
          </button>

          <button
            type="button"
            onClick={() => setView('chronicle')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1 font-semibold transition-colors ${
              view === 'chronicle'
                ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                : 'border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)] hover:text-[var(--navy)]'
            }`}
          >
            <ListOrdered className="h-3.5 w-3.5" />
            <span>성경사건연대기 (2,020)</span>
          </button>

          <button
            type="button"
            onClick={() => setView('summary')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1 font-semibold transition-colors ${
              view === 'summary'
                ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                : 'border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)] hover:text-[var(--navy)]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>구속사 핵심 요약</span>
          </button>
        </div>

        {view === 'fact' && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIframeKey((k) => k + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 font-medium text-[var(--ink)] hover:bg-[var(--night-2)]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> 새로고침
            </button>
            <a
              href={TIMELINE_EMBED_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 font-medium text-[var(--navy)] hover:border-[var(--gold)] hover:bg-[var(--gold-soft)]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[var(--gold)]" /> 새 탭에서 열기
            </a>
          </div>
        )}
      </div>

      {/* 1. Embedded Bible Timeline Web App */}
      {view === 'fact' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
          <iframe
            key={iframeKey}
            src={TIMELINE_EMBED_URL}
            title="성경 타임라인"
            className="h-full w-full flex-1 border-0 bg-white"
            allowFullScreen
          />
        </div>
      )}

      {/* 2. Optimized 2,020 Chronological Events Viewer */}
      {view === 'chronicle' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="space-y-2 border-b border-[var(--line)] bg-[var(--paper)] px-4 py-2.5 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--ink-soft)]" />
                  <input
                    type="text"
                    value={cQuery}
                    onChange={(e) => {
                      setCQuery(e.target.value);
                      setCPage(0);
                    }}
                    placeholder="주제 · 항목 · 연도 · 성구 · 설명 검색 (공백 AND)"
                    className="w-72 max-w-full rounded-md border border-[var(--line)] bg-[var(--card)] py-1.5 pl-8 pr-3 text-xs"
                  />
                </div>

                {chronicle && (
                  <select
                    value={cEra}
                    onChange={(e) => {
                      setCEra(e.target.value);
                      setCPage(0);
                    }}
                    className="max-w-[260px] rounded-md border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
                  >
                    <option value="전체">시대 전체 ({chronicle.rows.length.toLocaleString()})</option>
                    {chronicle.eras.map((er) => (
                      <option key={er.name} value={er.name}>
                        {er.name} ({er.count})
                      </option>
                    ))}
                  </select>
                )}

                {(cQuery || cGroup !== '전체' || cEra !== '전체') && (
                  <button
                    type="button"
                    onClick={() => {
                      setCQuery('');
                      setCGroup('전체');
                      setCEra('전체');
                      setCPage(0);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-medium text-[var(--navy)] hover:bg-[var(--night-2)]"
                  >
                    <RotateCcw className="h-3 w-3" /> 초기화
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-[var(--ink-soft)] tabular-nums">
                {chronicle && (
                  <span>
                    검색 <b className="text-[var(--navy)]">{chronicleFiltered.length.toLocaleString()}</b> /{' '}
                    {chronicle.rows.length.toLocaleString()}건
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 font-medium text-[var(--ink)] hover:bg-[var(--night-2)]"
                >
                  <Printer className="h-3.5 w-3.5" /> 인쇄
                </button>
              </div>
            </div>

            {chronicle && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCGroup('전체');
                    setCPage(0);
                  }}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    cGroup === '전체'
                      ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                      : 'border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)] hover:text-[var(--navy)]'
                  }`}
                >
                  전체 {chronicle.rows.length.toLocaleString()}
                </button>
                {chronicle.groups.map((grp) => (
                  <button
                    key={grp.name}
                    type="button"
                    onClick={() => {
                      setCGroup(cGroup === grp.name ? '전체' : grp.name);
                      setCPage(0);
                    }}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors tabular-nums ${
                      cGroup === grp.name
                        ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                        : 'border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)] hover:text-[var(--navy)]'
                    }`}
                  >
                    {grp.name} {grp.count}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-auto p-3 print:overflow-visible print:p-0">
            {chronicleLoading ? (
              <div className="flex h-full items-center justify-center text-xs font-semibold text-[var(--gold)]">
                성경사건연대기 2,020개 사건 색인을 구성하는 중...
              </div>
            ) : chronicleError ? (
              <div className="mx-auto mt-10 max-w-md rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-5 text-center text-xs text-[var(--danger)]">
                {chronicleError}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--line)] bg-[var(--card)] print:rounded-none print:border-0">
                <table className="w-full min-w-[1040px] border-collapse text-left text-xs print:min-w-0">
                  <thead className="sticky top-0 z-10 bg-[var(--paper)] text-[11px] font-bold text-[var(--navy)] shadow-[0_1px_0_var(--line)]">
                    <tr>
                      <th className="w-12 px-2.5 py-2 text-right">번호</th>
                      <th className="w-28 px-2.5 py-2">대분류</th>
                      <th className="w-36 px-2.5 py-2">시대</th>
                      <th className="w-52 px-2.5 py-2">주제</th>
                      <th className="w-56 px-2.5 py-2">항목</th>
                      <th className="w-24 px-2.5 py-2">연도</th>
                      <th className="w-32 px-2.5 py-2">성구</th>
                      <th className="min-w-[280px] px-2.5 py-2">설명</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line-soft)]">
                    {chroniclePagedRows.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-[var(--ink-soft)]">
                          검색 조건에 일치하는 사건이 없습니다.
                        </td>
                      </tr>
                    ) : (
                      chroniclePagedRows.map((row) => (
                        <tr key={row.num} className="align-top hover:bg-[var(--paper)]">
                          <td className="px-2.5 py-2 text-right text-[var(--ink-soft)] tabular-nums">
                            {row.num}
                          </td>
                          <td className="px-2.5 py-2 font-semibold text-[var(--gold)]">{row.group}</td>
                          <td className="px-2.5 py-2 font-semibold text-[var(--navy)]">{row.era}</td>
                          <td className="px-2.5 py-2 font-semibold text-[var(--ink)]">{row.topic}</td>
                          <td className="px-2.5 py-2 font-bold text-[var(--navy)]">{row.item}</td>
                          <td className="px-2.5 py-2 text-[var(--ink-soft)] tabular-nums">{row.year}</td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            {row.verseRef ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onJumpToVerse(
                                    row.verseRef!.book,
                                    row.verseRef!.chapter,
                                    row.verseRef!.verse
                                  )
                                }
                                title="이음성경 본문으로 이동"
                                className="inline-flex items-center gap-1 rounded border border-[var(--line)] bg-[var(--paper)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--blue)] hover:border-[var(--gold)] hover:bg-[var(--gold-soft)]"
                              >
                                <BookOpen className="h-3 w-3 text-[var(--gold)]" />
                                <span>{row.scripture}</span>
                              </button>
                            ) : (
                              <span className="font-semibold text-[var(--blue)]">{row.scripture}</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2 leading-relaxed text-[var(--ink)]">{row.desc}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {chronicleTotalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[var(--line)] bg-[var(--paper)] px-4 py-2 text-xs tabular-nums print:hidden">
              <span className="text-[var(--ink-soft)]">
                페이지 {chronicleSafePage + 1} / {chronicleTotalPages} (페이지당 {CHRONICLE_PAGE_SIZE}건)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={chronicleSafePage === 0}
                  onClick={() => setCPage((p) => Math.max(0, p - 1))}
                  className="inline-flex items-center gap-0.5 rounded border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 font-medium disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> 이전
                </button>
                <button
                  type="button"
                  disabled={chronicleSafePage >= chronicleTotalPages - 1}
                  onClick={() => setCPage((p) => Math.min(chronicleTotalPages - 1, p + 1))}
                  className="inline-flex items-center gap-0.5 rounded border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 font-medium disabled:opacity-40"
                >
                  다음 <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Curated OT + NT Redemptive Summary */}
      {view === 'summary' && (
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="mx-auto max-w-5xl space-y-5">
            <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-4">
              <div>
                <div className="text-[11px] font-bold tracking-wider text-[var(--gold)]">
                  REDEMPTIVE TIMELINE
                </div>
                <h1 className="text-xl font-bold text-[var(--navy)]">성경 구속사 핵심 타임라인</h1>
                <p className="mt-1 text-xs text-[var(--ink-soft)]">
                  창조부터 초대교회까지 주요 사건의 흐름을 살피고 해당 성경 본문으로 바로 이동합니다.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-lg border border-[var(--line)] bg-[var(--card)] p-0.5 text-xs">
                  {(
                    [
                      ['ALL', '전체'],
                      ['OT', '구약'],
                      ['NT', '신약'],
                    ] as const
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTestament(k)}
                      className={`rounded-md px-2.5 py-1 font-semibold ${
                        testament === k ? 'bg-[var(--navy)] text-white' : 'text-[var(--ink-soft)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--ink-soft)]" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="사건 · 인물 · 구절 검색"
                    className="w-48 rounded-lg border border-[var(--line)] bg-[var(--card)] py-1.5 pl-8 pr-3 text-xs"
                  />
                </div>
              </div>
            </header>

            <div className="flex flex-wrap gap-1.5">
              {TIMELINE_ERAS.map((era) => (
                <button
                  key={era}
                  type="button"
                  onClick={() => setSelectedEra(era)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    selectedEra === era
                      ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                      : 'border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)] hover:text-[var(--navy)]'
                  }`}
                >
                  {era}
                </button>
              ))}
            </div>

            {summaryFiltered.length === 0 ? (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-10 text-center text-xs text-[var(--ink-soft)]">
                조건에 맞는 타임라인 사건이 없습니다.
              </div>
            ) : (
              <div className="relative space-y-4 pl-6 before:absolute before:bottom-2 before:left-2.5 before:top-2 before:w-0.5 before:bg-[var(--line)]">
                {summaryFiltered.map((ev) => (
                  <article
                    key={ev.id}
                    className="relative rounded-xl border border-[var(--line)] bg-[var(--card)] p-4 shadow-xs transition-shadow hover:shadow-md"
                  >
                    <span
                      className={`absolute -left-[22px] top-5 h-3.5 w-3.5 rounded-full border-2 border-[var(--paper)] ${
                        ev.testament === 'NT' ? 'bg-[var(--blue)]' : 'bg-[var(--gold)]'
                      }`}
                    />

                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                          <span className="rounded bg-[var(--gold-soft)] px-2 py-0.5 text-[var(--gold)]">
                            {ev.era}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[var(--ink-soft)] tabular-nums">
                            <CalendarRange className="h-3 w-3" /> {ev.period}
                          </span>
                        </div>
                        <h2 className="mt-1.5 text-base font-bold text-[var(--navy)]">{ev.title}</h2>
                      </div>

                      <button
                        type="button"
                        onClick={() => onJumpToVerse(ev.bookIndex, ev.chapter, ev.verse)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-1.5 text-xs font-bold text-[var(--navy)] hover:border-[var(--gold)] hover:bg-[var(--gold-soft)]"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-[var(--gold)]" />
                        <span>{ev.refLabel} 바로가기</span>
                      </button>
                    </div>

                    <p className="mt-2 text-[13px] leading-relaxed text-[var(--ink)]">{ev.summary}</p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-soft)] pt-2.5 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5 text-[var(--ink-soft)]">
                        <Users className="h-3.5 w-3.5 text-[var(--gold)]" />
                        {ev.figures.map((fig) => (
                          <span
                            key={fig}
                            className="rounded bg-[var(--night)] px-2 py-0.5 text-[11px] font-medium text-[var(--navy)]"
                          >
                            {fig}
                          </span>
                        ))}
                      </div>
                      <div className="text-[11.5px] font-medium text-[var(--blue)]">
                        구속사 의미: {ev.significance}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
