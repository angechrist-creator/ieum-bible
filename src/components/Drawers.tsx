import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FilePlus2,
  FolderUp,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bibleinfo,
  bcvLabel,
  BOOK_ID_BY_FULL,
  DEFAULT_SETTINGS,
  displayName,
  findVerses,
  FONT_OPTIONS,
  getChapterRows,
  getStoreNames,
  HIDE_NAMES,
  PTS,
  wrapPTS,
} from '../data/bibleInfo';
import { packNorm } from '../data/ieumPacks';
import type {
  AppDialog,
  AppSettings,
  BiblePos,
  DataStoreState,
  DrawerTool,
  IeumPack,
  SearchHit,
} from '../types/bible';
import { downloadBlob } from '../utils/docParsers';
import { estimateStorageUsage } from '../utils/localDb';
import type { PackManifest } from '../utils/packLoader';
import { importBibleDataFile } from '../utils/sqliteLoader';
import { hiliteHtml, safeHtml } from '../utils/textRender';
import { readAllZipFiles } from '../utils/zip';
import type { BcvAnchorRect } from './BcvPopover';

const BACK_SWATCHES = [
  '#f5efe2',
  '#faf6ec',
  '#eef3f6',
  '#eef3ec',
  '#f8f1f1',
  '#f3eef6',
  '#ffffff',
  '#eceae3',
];

const DRAWER_TITLES: Record<Exclude<DrawerTool, ''>, string> = {
  search: '성구 · 원어코드 검색',
  extract: '성경절 추출',
  data: '데이터 파일 등록',
  packs: '자료 팩 업데이트',
  settings: '환경 설정',
  help: '도움말 · 단축키',
};

interface DrawersProps {
  tool: DrawerTool;
  store: DataStoreState;
  settings: AppSettings;
  pos: BiblePos;
  customPacks: Record<string, IeumPack>;
  packManifest?: PackManifest | null;
  searchModeInitial?: 'word' | 'code';
  onClose: () => void;
  onNavigate: (b: number, c: number, v: number) => void;
  onSelectCode: (code: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  onImportFiles: (
    results: Awaited<ReturnType<typeof importBibleDataFile>>[]
  ) => void;
  onDeleteRegisteredFile: (name: string, table: string) => void;
  onRestoreDemoStore: () => void;
  onClearStore: () => void;
  onSaveCustomPacks: (packs: Record<string, IeumPack>) => void;
  onOpenBcvPopover: (
    initial: BiblePos,
    rect: BcvAnchorRect,
    callback: (next: BiblePos) => void
  ) => void;
  onNotify: (msg: string, kind?: 'info' | 'warn') => void;
  onDialog: (d: AppDialog) => void;
}

export function Drawers({
  tool,
  store,
  settings,
  pos,
  customPacks,
  packManifest,
  searchModeInitial = 'word',
  onClose,
  onNavigate,
  onSelectCode,
  onUpdateSettings,
  onResetSettings,
  onImportFiles,
  onDeleteRegisteredFile,
  onRestoreDemoStore,
  onClearStore,
  onSaveCustomPacks,
  onOpenBcvPopover,
  onNotify,
  onDialog,
}: DrawersProps) {
  // Search State
  const [srMode, setSrMode] = useState<'word' | 'code'>(searchModeInitial);
  const allBibleNames = useMemo(
    () =>
      [
        ...getStoreNames(store, '성경역본'),
        ...getStoreNames(store, '코드역본'),
        ...getStoreNames(store, '성경주석'),
      ].filter((n) => !HIDE_NAMES.includes(n)),
    [store]
  );
  const sdbNames = useMemo(
    () => getStoreNames(store, '코드역본').filter((n) => !HIDE_NAMES.includes(n)),
    [store]
  );
  const [srVer, setSrVer] = useState<string>('');
  const [srQuery, setSrQuery] = useState('');
  const [srCodeInput, setSrCodeInput] = useState('');
  const [srB1, setSrB1] = useState(0);
  const [srB2, setSrB2] = useState(65);
  const [srHits, setSrHits] = useState<SearchHit[]>([]);
  const [srWords, setSrWords] = useState<string[]>([]);
  const [srOcc, setSrOcc] = useState(0);
  const [srFilterBook, setSrFilterBook] = useState<number | null>(null);
  const [srPage, setSrPage] = useState(0);
  const [srSearched, setSrSearched] = useState(false);

  // Extract State
  const [exFrom, setExFrom] = useState<BiblePos>({ b: pos.b, c: pos.c, v: 0 });
  const [exTo, setExTo] = useState<BiblePos>({
    b: pos.b,
    c: pos.c,
    v: Math.max(0, Math.min(4, Bibleinfo.getVerseNumber(pos.b, pos.c) - 1)),
  });
  const [exVersions, setExVersions] = useState<string[]>(() =>
    allBibleNames.length ? [allBibleNames[0]] : []
  );
  const [exResult, setExResult] = useState('');

  // Data Drop & Storage Info State
  const [dataBusy, setDataBusy] = useState(false);
  const [storageInfo, setStorageInfo] = useState<{ usageBytes: number; quotaBytes: number } | null>(
    null
  );
  const dataInputRef = useRef<HTMLInputElement>(null);
  const packInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (tool === 'data' || tool === 'packs') {
      void estimateStorageUsage().then(setStorageInfo);
    }
  }, [tool, store.files.length, customPacks]);

  useEffect(() => {
    if (allBibleNames.length > 0 && exVersions.every((v) => !allBibleNames.includes(v))) {
      setExVersions([allBibleNames[0]]);
    }
  }, [allBibleNames, exVersions]);

  useEffect(() => {
    if (tool === 'search') {
      setSrMode(searchModeInitial);
    }
  }, [tool, searchModeInitial]);

  const activeSrVer =
    srMode === 'code'
      ? sdbNames.includes(srVer)
        ? srVer
        : sdbNames[0] || ''
      : allBibleNames.includes(srVer)
        ? srVer
        : allBibleNames[0] || '';

  const runSearch = () => {
    if (!activeSrVer) {
      onNotify(
        srMode === 'code'
          ? '코드역본(.sdb)이 등록되어 있어야 합니다.'
          : '검색할 역본/주석 데이터가 없습니다.',
        'warn'
      );
      return;
    }

    if (srMode === 'code') {
      const code = srCodeInput.trim().toUpperCase();
      if (!/^[HG]\d+$/.test(code)) {
        onNotify('원어코드는 H 또는 G로 시작하는 숫자여야 합니다 (예: H1254)', 'warn');
        return;
      }
      const rawHits = findVerses(store, activeSrVer, [code], srB1, srB2, false);
      const tokenRe = new RegExp(`<(?:W\\s*)?${code}>`, 'i');
      const filtered = rawHits.filter((h) => tokenRe.test(h.btext));
      const occRe = new RegExp(`<(?:W\\s*)?${code}>`, 'gi');
      let occCount = 0;
      for (const h of filtered) {
        const m = h.btext.match(occRe);
        if (m) occCount += m.length;
      }
      setSrHits(filtered);
      setSrWords([code]);
      setSrOcc(occCount);
      setSrFilterBook(null);
      setSrPage(0);
      setSrSearched(true);
      onSelectCode(code);
      return;
    }

    const words = srQuery
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!words.length) {
      onNotify('검색어를 입력하세요.', 'warn');
      return;
    }

    const hits = findVerses(store, activeSrVer, words, srB1, srB2, false);
    const re = new RegExp(
      words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
      'gi'
    );
    let occCount = 0;
    for (const h of hits) {
      const m = h.btext.match(re);
      if (m) occCount += m.length;
    }
    setSrHits(hits);
    setSrWords(words);
    setSrOcc(occCount);
    setSrFilterBook(null);
    setSrPage(0);
    setSrSearched(true);
  };

  // O(1) book count map
  const bookCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const h of srHits) {
      map.set(h.book, (map.get(h.book) || 0) + 1);
    }
    return map;
  }, [srHits]);

  const displayedHits = useMemo(
    () => (srFilterBook == null ? srHits : srHits.filter((h) => h.book === srFilterBook)),
    [srHits, srFilterBook]
  );

  const PAGE = 1000;
  const pagedHits = displayedHits.slice(srPage * PAGE, (srPage + 1) * PAGE);
  const pageCount = Math.max(1, Math.ceil(displayedHits.length / PAGE));

  const runExtract = () => {
    const chosen = exVersions.filter((v) => store.bible[v]);
    if (!chosen.length) {
      onNotify('추출할 역본을 1개 이상 선택하세요.', 'warn');
      return;
    }
    const startTuple = exFrom.b * 1_000_000 + exFrom.c * 1000 + exFrom.v;
    const endTuple = exTo.b * 1_000_000 + exTo.c * 1000 + exTo.v;
    const [from, to] = startTuple <= endTuple ? [exFrom, exTo] : [exTo, exFrom];

    const out: string[] = [];
    let count = 0;

    for (let b = from.b; b <= to.b; b++) {
      const cStart = b === from.b ? from.c : 0;
      const cEnd = b === to.b ? to.c : Bibleinfo.getChapterNumber(b) - 1;
      for (let c = cStart; c <= cEnd; c++) {
        const vStart = b === from.b && c === from.c ? from.v : 0;
        const vEnd =
          b === to.b && c === to.c ? to.v : Bibleinfo.getVerseNumber(b, c) - 1;
        for (let v = vStart; v <= vEnd; v++) {
          if (++count > 2000) {
            onNotify('최대 2,000절까지 추출할 수 있습니다.', 'warn');
            setExResult(out.join('\n'));
            return;
          }
          for (const ver of chosen) {
            const rows = getChapterRows(store, ver, b, c);
            const rawText = rows?.[v];
            if (rawText == null) continue;
            const plain = rawText
              .replace(/<W\s*[HG]\d+>/gi, '')
              .replace(/<[^>]+>/g, '')
              .trim();
            const bookName = settings.bExtractBookNameAbbr
              ? Bibleinfo.getShortBookName(b)
              : Bibleinfo.getFullBookName(b);
            const refStr = `${bookName} ${c + 1}:${v + 1}`;
            const verStr = settings.ExVerNameAdd ? ` (${displayName(ver)})` : '';
            const wrappedRef = wrapPTS(refStr + verStr, settings.ExBCVPTS);
            const wrappedBody = wrapPTS(plain, settings.ExBTextPTS);

            if (settings.ExBCVFront) {
              out.push(
                settings.bBCVTextNewLineEx
                  ? `${wrappedRef}\n${wrappedBody}`
                  : `${wrappedRef} ${wrappedBody}`
              );
            } else {
              out.push(
                settings.bBCVTextNewLineEx
                  ? `${wrappedBody}\n${wrappedRef}`
                  : `${wrappedBody} ${wrappedRef}`
              );
            }
            if (settings.bExtractCCBNewLine) out.push('');
          }
        }
      }
    }

    const finalStr = out.join('\n').trim();
    setExResult(finalStr);
    if (!finalStr) {
      onNotify('선택한 범위에 본문 데이터가 없습니다.', 'warn');
    } else {
      onNotify(`${count}절을 추출했습니다.`);
    }
  };

  const copyText = (txt: string) => {
    if (!txt) return;
    const done = () => onNotify('클립보드에 복사했습니다.');
    const fallbackCopy = () => {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        done();
      } catch {
        onNotify('복사에 실패했습니다.', 'warn');
      }
      ta.remove();
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(txt).then(done, fallbackCopy);
    } else {
      fallbackCopy();
    }
  };

  const handleDataFiles = async (fileList: FileList | null) => {
    if (!fileList || !fileList.length) return;
    setDataBusy(true);
    try {
      const results = [];
      for (const file of Array.from(fileList)) {
        try {
          const res = await importBibleDataFile(file);
          results.push(res);
        } catch (err) {
          onNotify(err instanceof Error ? err.message : `${file.name} 읽기 실패`, 'warn');
        }
      }
      if (results.length > 0) {
        onImportFiles(results);
      }
    } finally {
      setDataBusy(false);
    }
  };

  const handlePackFiles = async (fileList: FileList | null) => {
    if (!fileList || !fileList.length) return;
    const next = { ...customPacks };
    let count = 0;

    const addCandidate = (obj: unknown) => {
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const raw = obj as any;
      const scopeBook = raw.book_id || raw.scope?.book_id || String(raw.pack_id || '').match(/^PACK\.([A-Z0-9]{3})\.(\d{3})$/)?.[1];
      const scopeChap = raw.chapter ?? raw.scope?.chapter ?? (String(raw.pack_id || '').match(/^PACK\.([A-Z0-9]{3})\.(\d{3})$/)?.[2] ? Number(String(raw.pack_id).match(/^PACK\.([A-Z0-9]{3})\.(\d{3})$/)?.[2]) : null);
      if (scopeBook && scopeChap != null && raw.units && raw.assets) {
        const patched = { ...raw, book_id: scopeBook, chapter: Number(scopeChap) };
        const norm = packNorm(patched) as IeumPack;
        const key = `${norm.book_id}.${norm.chapter}`;
        next[key] = norm;
        count++;
        return;
      }
      for (const val of Object.values(raw)) {
        if (val && typeof val === 'object' && 'units' in val && 'assets' in val) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const v = val as any;
          const b = v.book_id || v.scope?.book_id;
          const c = v.chapter ?? v.scope?.chapter;
          if (!b || c == null) continue;
          const norm = packNorm({ ...v, book_id: b, chapter: Number(c) }) as IeumPack;
          const key = `${norm.book_id}.${norm.chapter}`;
          next[key] = norm;
          count++;
        }
      }
    };

    for (const file of Array.from(fileList)) {
      try {
        if (/\.zip$/i.test(file.name)) {
          const entries = await readAllZipFiles(await file.arrayBuffer());
          const td = new TextDecoder();
          for (const [entryName, bytes] of Object.entries(entries)) {
            if (/\.json$/i.test(entryName)) {
              addCandidate(JSON.parse(td.decode(bytes)));
            }
          }
        } else if (/\.json$/i.test(file.name)) {
          const txt = await file.text();
          addCandidate(JSON.parse(txt));
        } else {
          onNotify(`${file.name}: .json 또는 .zip 파일만 지원합니다.`, 'warn');
        }
      } catch (err) {
        onNotify(
          `${file.name} 처리 실패: ${err instanceof Error ? err.message : '형식 오류'}`,
          'warn'
        );
      }
    }

    if (count > 0) {
      onSaveCustomPacks(next);
      onNotify(`${count}개의 지식 팩을 등록했습니다.`);
    } else {
      onNotify('유효한 이음 지식 팩을 찾지 못했습니다.', 'warn');
    }
  };

  const customPackEntries = useMemo(
    () =>
      Object.entries(customPacks).sort((a, b) => a[0].localeCompare(b[0])),
    [customPacks]
  );

  const reverseBookIdx = (bookId: string): number => {
    for (const [fullName, id] of Object.entries(BOOK_ID_BY_FULL)) {
      if (id === bookId) return Bibleinfo.getBookNumberByFull(fullName);
    }
    return 0;
  };

  if (!tool) return null;

  return (
    <aside className="flex h-full w-full max-w-[440px] shrink-0 flex-col border-l border-[var(--line)] bg-[var(--card)] shadow-xl">
      <header className="flex shrink-0 items-center justify-between border-b border-[var(--line)] bg-[var(--paper)] px-4 py-2.5">
        <h2 className="text-sm font-bold text-[var(--navy)]">{DRAWER_TITLES[tool]}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="패널 닫기"
          className="rounded-md p-1 text-[var(--ink-soft)] hover:bg-[var(--night-2)] hover:text-[var(--ink)]"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 text-xs">
        {/* 1. SEARCH */}
        {tool === 'search' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--night)] p-1">
              <button
                type="button"
                onClick={() => setSrMode('word')}
                className={`rounded-md py-1.5 font-semibold transition-colors ${
                  srMode === 'word'
                    ? 'bg-[var(--navy)] text-white'
                    : 'text-[var(--ink-soft)] hover:text-[var(--navy)]'
                }`}
              >
                성구 검색
              </button>
              <button
                type="button"
                onClick={() => setSrMode('code')}
                className={`rounded-md py-1.5 font-semibold transition-colors ${
                  srMode === 'code'
                    ? 'bg-[var(--navy)] text-white'
                    : 'text-[var(--ink-soft)] hover:text-[var(--navy)]'
                }`}
              >
                원어코드 검색
              </button>
            </div>

            <div className="space-y-2 rounded-lg border border-[var(--line)] bg-[var(--paper)] p-3">
              <div className="flex items-center gap-2">
                <label className="w-16 shrink-0 font-semibold text-[var(--navy)]">대상 역본</label>
                <select
                  value={activeSrVer}
                  onChange={(e) => setSrVer(e.target.value)}
                  className="flex-1 rounded border border-[var(--line)] bg-[var(--card)] px-2 py-1 text-xs"
                >
                  {(srMode === 'code' ? sdbNames : allBibleNames).map((n) => (
                    <option key={n} value={n}>
                      {displayName(n)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label className="w-16 shrink-0 font-semibold text-[var(--navy)]">검색 범위</label>
                <select
                  value={srB1}
                  onChange={(e) => setSrB1(Number(e.target.value))}
                  className="flex-1 rounded border border-[var(--line)] bg-[var(--card)] px-1.5 py-1 text-xs"
                >
                  {Bibleinfo.full.map((n, i) => (
                    <option key={i} value={i}>
                      {n}
                    </option>
                  ))}
                </select>
                <span className="text-[var(--ink-soft)]">~</span>
                <select
                  value={srB2}
                  onChange={(e) => setSrB2(Number(e.target.value))}
                  className="flex-1 rounded border border-[var(--line)] bg-[var(--card)] px-1.5 py-1 text-xs"
                >
                  {Bibleinfo.full.map((n, i) => (
                    <option key={i} value={i}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-1.5 pt-1">
                {srMode === 'word' ? (
                  <input
                    type="text"
                    value={srQuery}
                    onChange={(e) => setSrQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && runSearch()}
                    placeholder="예: 하나님 세상 사랑 (공백은 AND)"
                    className="flex-1 rounded-md border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs"
                  />
                ) : (
                  <input
                    type="text"
                    value={srCodeInput}
                    onChange={(e) => setSrCodeInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && runSearch()}
                    placeholder="원어코드 예: H1254 또는 G25"
                    className="flex-1 rounded-md border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-mono"
                  />
                )}
                <button
                  type="button"
                  onClick={runSearch}
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--navy)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--navy-soft)]"
                >
                  <Search className="h-3.5 w-3.5" /> 검색
                </button>
              </div>
            </div>

            {srSearched && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[12px] text-[var(--ink-soft)]">
                  <span>
                    검색 결과 <b className="text-[var(--navy)]">{srHits.length}</b>절 · 총{' '}
                    <b className="text-[var(--gold)]">{srOcc}</b>회 일치
                  </span>
                  {srFilterBook != null && (
                    <button
                      type="button"
                      onClick={() => {
                        setSrFilterBook(null);
                        setSrPage(0);
                      }}
                      className="font-semibold text-[var(--blue)] hover:underline"
                    >
                      전체 보기
                    </button>
                  )}
                </div>

                {bookCounts.size > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {Array.from(bookCounts.entries()).map(([bk, cnt]) => (
                      <button
                        key={bk}
                        type="button"
                        onClick={() => {
                          setSrFilterBook(srFilterBook === bk ? null : bk);
                          setSrPage(0);
                        }}
                        className={`rounded-md border px-2 py-0.5 text-[11px] tabular-nums transition-colors ${
                          srFilterBook === bk
                            ? 'border-[var(--navy)] bg-[var(--navy)] text-white font-bold'
                            : 'border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--night-2)]'
                        }`}
                      >
                        {Bibleinfo.getShortBookName(bk)} {cnt}
                      </button>
                    ))}
                  </div>
                )}

                {pagedHits.length === 0 ? (
                  <p className="py-8 text-center text-[var(--ink-soft)]">일치하는 구절이 없습니다.</p>
                ) : (
                  <div className="space-y-1.5">
                    {pagedHits.map((h, i) => {
                      const bookLabel = settings.bSearchBookNameAbbr
                        ? Bibleinfo.getShortBookName(h.book)
                        : Bibleinfo.getFullBookName(h.book);
                      const html = hiliteHtml(safeHtml(h.btext), srWords);
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => onNavigate(h.book, h.chapter, h.verse)}
                          className="w-full rounded-lg border border-[var(--line-soft)] bg-[var(--paper)] p-2.5 text-left hover:border-[var(--gold)] hover:bg-[var(--gold-soft)]/40"
                        >
                          <div className="mb-1 font-bold text-[var(--navy)] tabular-nums">
                            {bookLabel} {h.chapter + 1}:{h.verse + 1}
                          </div>
                          <div
                            className="text-[12.5px] leading-relaxed text-[var(--ink)]"
                            dangerouslySetInnerHTML={{ __html: html }}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}

                {pageCount > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      disabled={srPage === 0}
                      onClick={() => setSrPage((p) => Math.max(0, p - 1))}
                      className="rounded border border-[var(--line)] px-2 py-1 disabled:opacity-40"
                    >
                      이전
                    </button>
                    <span className="tabular-nums">
                      {srPage + 1} / {pageCount}
                    </span>
                    <button
                      type="button"
                      disabled={srPage >= pageCount - 1}
                      onClick={() => setSrPage((p) => Math.min(pageCount - 1, p + 1))}
                      className="rounded border border-[var(--line)] px-2 py-1 disabled:opacity-40"
                    >
                      다음
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 2. EXTRACT */}
        {tool === 'extract' && (
          <div className="space-y-3">
            <div className="space-y-2 rounded-lg border border-[var(--line)] bg-[var(--paper)] p-3">
              <div className="flex items-center justify-between gap-2 pb-0.5">
                <span className="text-[11px] font-semibold text-[var(--ink-soft)]">추출 범위</span>
                <button
                  type="button"
                  onClick={() => {
                    setExFrom({ b: pos.b, c: pos.c, v: 0 });
                    setExTo({
                      b: pos.b,
                      c: pos.c,
                      v: Math.max(0, Bibleinfo.getVerseNumber(pos.b, pos.c) - 1),
                    });
                  }}
                  className="rounded border border-[var(--line)] bg-[var(--card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--blue)] hover:border-[var(--gold)]"
                >
                  현재 장 전체 적용
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--navy)]">시작 구절</span>
                <button
                  type="button"
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    onOpenBcvPopover(exFrom, r, (next) => setExFrom(next));
                  }}
                  className="rounded border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 font-semibold text-[var(--navy)] tabular-nums hover:border-[var(--gold)]"
                >
                  {Bibleinfo.getFullBookName(exFrom.b)} {exFrom.c + 1}:{exFrom.v + 1}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--navy)]">끝 구절</span>
                <button
                  type="button"
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    onOpenBcvPopover(exTo, r, (next) => setExTo(next));
                  }}
                  className="rounded border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 font-semibold text-[var(--navy)] tabular-nums hover:border-[var(--gold)]"
                >
                  {Bibleinfo.getFullBookName(exTo.b)} {exTo.c + 1}:{exTo.v + 1}
                </button>
              </div>

              <div className="pt-1">
                <div className="mb-1.5 font-semibold text-[var(--navy)]">추출 역본 선택</div>
                <div className="flex flex-wrap gap-1.5">
                  {allBibleNames.map((n) => {
                    const active = exVersions.includes(n);
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          setExVersions((prev) =>
                            prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n]
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11.5px] font-medium ${
                          active
                            ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                            : 'border-[var(--line)] bg-[var(--card)] text-[var(--ink)]'
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                        {displayName(n)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11.5px]">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={settings.ExVerNameAdd}
                    onChange={(e) => onUpdateSettings({ ExVerNameAdd: e.target.checked })}
                  />
                  역본명 표기
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={settings.ExBCVFront}
                    onChange={(e) => onUpdateSettings({ ExBCVFront: e.target.checked })}
                  />
                  장절 앞배치
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={settings.bExtractBookNameAbbr}
                    onChange={(e) =>
                      onUpdateSettings({ bExtractBookNameAbbr: e.target.checked })
                    }
                  />
                  약어 책명
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={settings.bExtractCCBNewLine}
                    onChange={(e) =>
                      onUpdateSettings({ bExtractCCBNewLine: e.target.checked })
                    }
                  />
                  구절마다 빈 줄
                </label>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={runExtract}
                  className="flex-1 rounded-md bg-[var(--navy)] py-1.5 font-semibold text-white hover:bg-[var(--navy-soft)]"
                >
                  추출하기
                </button>
                <button
                  type="button"
                  disabled={!exResult}
                  onClick={() => copyText(exResult)}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--card)] px-3 py-1.5 font-semibold text-[var(--navy)] hover:bg-[var(--night-2)] disabled:opacity-40"
                >
                  <Copy className="h-3.5 w-3.5" /> 복사
                </button>
              </div>
            </div>

            <textarea
              value={exResult}
              onChange={(e) => setExResult(e.target.value)}
              rows={12}
              placeholder="추출된 성경 본문이 여기에 표시됩니다."
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] p-2.5 text-xs leading-relaxed"
            />
          </div>
        )}

        {/* 3. DATA REGISTRATION */}
        {tool === 'data' && (
          <div className="space-y-3">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleDataFiles(e.dataTransfer.files);
              }}
              onClick={() => dataInputRef.current?.click()}
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--stone)] bg-[var(--paper)] p-5 text-center transition-colors hover:border-[var(--gold)] hover:bg-[var(--gold-soft)]/30"
            >
              <FolderUp className="h-7 w-7 text-[var(--gold)]" />
              <div className="font-bold text-[var(--navy)]">
                {dataBusy ? '데이터 읽는 중...' : '성경·주석·사전 파일 끌어놓기 또는 클릭'}
              </div>
              <p className="text-[11px] text-[var(--ink-soft)]">
                지원 형식: .bdb (성경) · .cdb (주석/관주/분해) · .sdb (원어코드) · .dct (원어사전) · .json
              </p>
              <p className="text-[10.5px] font-medium text-[#4E7A5F]">
                등록된 파일은 외부로 전송되지 않고 이 PC 브라우저(IndexedDB)에 영구 저장됩니다.
              </p>
              <input
                ref={dataInputRef}
                type="file"
                multiple
                accept=".bdb,.cdb,.sdb,.dct,.json,.db,.sqlite"
                className="hidden"
                onChange={(e) => {
                  void handleDataFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onRestoreDemoStore}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-[var(--line)] bg-[var(--paper)] py-1.5 font-semibold text-[var(--navy)] hover:bg-[var(--night-2)]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> 데모 데이터 복원
              </button>
              <button
                type="button"
                onClick={() =>
                  onDialog({
                    kind: 'confirm',
                    title: '데이터 전체 비우기',
                    message: '이 PC 브라우저(IndexedDB)에 저장된 모든 성경/주석/사전 데이터를 삭제하시겠습니까?',
                    onConfirm: onClearStore,
                  })
                }
                className="inline-flex items-center gap-1 rounded-md border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3 py-1.5 font-semibold text-[var(--danger)] hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" /> 전체 비우기
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="font-bold text-[var(--navy)]">
                  등록된 파일 ({store.files.length}개)
                </div>
                {storageInfo && (
                  <span className="text-[10.5px] text-[var(--ink-soft)] tabular-nums">
                    본체 저장소 {(storageInfo.usageBytes / (1024 * 1024)).toFixed(1)} MB 사용 중
                  </span>
                )}
              </div>
              {store.files.length === 0 ? (
                <p className="py-4 text-center text-[var(--ink-soft)]">등록된 데이터가 없습니다.</p>
              ) : (
                store.files.map((f, i) => (
                  <div
                    key={`${f.name}-${i}`}
                    className="flex items-center justify-between rounded-lg border border-[var(--line-soft)] bg-[var(--paper)] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-[var(--navy)]">
                          {displayName(f.name)}
                        </span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.2 text-[10px] font-bold ${
                            f.source === 'local'
                              ? 'bg-[#E6F1EA] text-[#2F5E41]'
                              : 'bg-[var(--night-2)] text-[var(--ink-soft)]'
                          }`}
                        >
                          {f.source === 'local' ? '본체 영구저장' : '샘플'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--ink-soft)] tabular-nums">
                        {f.kind} · {f.rows.toLocaleString()}행
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteRegisteredFile(f.name, f.table)}
                      title="제거"
                      className="rounded p-1 text-[var(--ink-soft)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 4. KNOWLEDGE PACKS */}
        {tool === 'packs' && (
          <div className="space-y-3">
            {packManifest && (
              <div className="rounded-xl border border-[#4E7A5F]/35 bg-[#F2F7F4] p-3 text-xs space-y-1">
                <div className="font-bold text-[#2F5E41]">
                  기본 탑재 통합 지식 팩 ({packManifest.stats.bookCount}권 · {packManifest.stats.chapterCount}장)
                </div>
                <p className="text-[11px] leading-relaxed text-[var(--ink)]">
                  엔티티 {packManifest.stats.canonicalEntities.toLocaleString()}개 단일화 · 공용 지도/계보/도해{' '}
                  {packManifest.stats.sharedAssets}종 · 축척 SVG 도해 {packManifest.stats.figureSvgs}종 내장 완료
                </p>
                <p className="text-[10.5px] text-[var(--ink-soft)]">
                  권별 지연 로딩 방식으로 필요한 장만 빠르게 불러옵니다. 추가 제작한 신약·소선지서 팩은 아래에 올려 확장할 수 있습니다.
                </p>
              </div>
            )}

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handlePackFiles(e.dataTransfer.files);
              }}
              onClick={() => packInputRef.current?.click()}
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--stone)] bg-[var(--paper)] p-5 text-center transition-colors hover:border-[var(--gold)] hover:bg-[var(--gold-soft)]/30"
            >
              <FilePlus2 className="h-7 w-7 text-[var(--gold)]" />
              <div className="font-bold text-[var(--navy)]">
                이음 지식 팩 (.json / .zip) 추가하기
              </div>
              <p className="text-[11px] text-[var(--ink-soft)]">
                등록된 지식 팩은 브라우저에 안전하게 보관됩니다.
              </p>
              <input
                ref={packInputRef}
                type="file"
                multiple
                accept=".json,.zip"
                className="hidden"
                onChange={(e) => {
                  void handlePackFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(customPacks, null, 2)], {
                    type: 'application/json',
                  });
                  downloadBlob(blob, 'ieum-custom-packs.json');
                  onNotify('사용자 팩을 JSON으로 내보냈습니다.');
                }}
                disabled={Object.keys(customPacks).length === 0}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-[var(--line)] bg-[var(--paper)] py-1.5 font-semibold text-[var(--navy)] disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" /> 사용자 팩 백업
              </button>
              <button
                type="button"
                disabled={Object.keys(customPacks).length === 0}
                onClick={() =>
                  onDialog({
                    kind: 'confirm',
                    title: '사용자 팩 초기화',
                    message: '추가 등록한 사용자 지식 팩을 모두 삭제하고 기본 팩만 남길까요?',
                    onConfirm: () => {
                      onSaveCustomPacks({});
                      onNotify('사용자 팩을 초기화했습니다.');
                    },
                  })
                }
                className="inline-flex items-center gap-1 rounded-md border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3 py-1.5 font-semibold text-[var(--danger)] disabled:opacity-40"
              >
                초기화
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="font-bold text-[var(--navy)]">
                추가 등록된 지식 팩 ({customPackEntries.length}장)
              </div>
              {customPackEntries.length === 0 ? (
                <p className="rounded-lg border border-[var(--line-soft)] bg-[var(--paper)] px-3 py-5 text-center text-[11.5px] text-[var(--ink-soft)]">
                  추가 등록된 사용자 지식 팩이 없습니다.
                </p>
              ) : (
                customPackEntries.map(([key, pk]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between rounded-lg border border-[var(--line-soft)] bg-[var(--paper)] px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => onNavigate(reverseBookIdx(pk.book_id), pk.chapter - 1, 0)}
                      className="min-w-0 text-left hover:underline"
                    >
                      <div className="font-semibold text-[var(--navy)]">
                        {key}{' '}
                        <span className="ml-1 rounded bg-[var(--gold-soft)] px-1.5 py-0.2 text-[10px] font-bold text-[var(--gold)]">
                          사용자
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--ink-soft)] tabular-nums">
                        절 단락 {Object.keys(pk.units || {}).length}개 · 자료 카드{' '}
                        {Object.keys(pk.assets || {}).length}개
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const copy = { ...customPacks };
                        delete copy[key];
                        onSaveCustomPacks(copy);
                      }}
                      title="삭제"
                      className="rounded p-1 text-[var(--ink-soft)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 5. SETTINGS */}
        {tool === 'settings' && (
          <div className="space-y-4">
            <section className="space-y-2 rounded-lg border border-[var(--line)] bg-[var(--paper)] p-3">
              <h3 className="font-bold text-[var(--navy)]">화면 열 표시</h3>
              <div className="grid grid-cols-3 gap-2">
                {(['B', 'C', 'D'] as const).map((c, idx) => {
                  const key = `Column${c}Show` as keyof AppSettings;
                  return (
                    <label key={c} className="flex items-center gap-1.5 font-medium">
                      <input
                        type="checkbox"
                        checked={Boolean(settings[key])}
                        onChange={(e) => onUpdateSettings({ [key]: e.target.checked })}
                      />
                      {idx + 2}열 ({c})
                    </label>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] p-3">
              <h3 className="font-bold text-[var(--navy)]">글꼴 · 본문 표시</h3>
              <label className="block space-y-1">
                <span className="block text-[11px] text-[var(--ink-soft)]">텍스트 글꼴 (폰트)</span>
                <select
                  value={settings.FontName}
                  onChange={(e) => {
                    const nextFont = e.target.value;
                    const opt = FONT_OPTIONS.find((f) => f.id === nextFont);
                    onUpdateSettings({
                      FontName: nextFont,
                      BodySerif: opt ? opt.isSerif : settings.BodySerif,
                    });
                  }}
                  className="w-full rounded border border-[var(--line)] bg-[var(--card)] px-2 py-1.5 text-xs font-medium text-[var(--navy)]"
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--ink-soft)]">본문 글자 크기 (pt)</span>
                  <input
                    type="number"
                    min={9}
                    max={28}
                    value={settings.FontSize}
                    onChange={(e) => onUpdateSettings({ FontSize: e.target.value })}
                    className="w-full rounded border border-[var(--line)] bg-[var(--card)] px-2 py-1"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--ink-soft)]">줄 간격</span>
                  <input
                    type="number"
                    step="0.1"
                    min={1.1}
                    max={3.0}
                    value={settings.LineHeight}
                    onChange={(e) => onUpdateSettings({ LineHeight: e.target.value })}
                    className="w-full rounded border border-[var(--line)] bg-[var(--card)] px-2 py-1"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--ink-soft)]">원어 히브리 크기</span>
                  <input
                    type="number"
                    min={12}
                    max={36}
                    value={settings.FontSizeHeb}
                    onChange={(e) => onUpdateSettings({ FontSizeHeb: e.target.value })}
                    className="w-full rounded border border-[var(--line)] bg-[var(--card)] px-2 py-1"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--ink-soft)]">원어 헬라 크기</span>
                  <input
                    type="number"
                    min={12}
                    max={36}
                    value={settings.FontSizeGrk}
                    onChange={(e) => onUpdateSettings({ FontSizeGrk: e.target.value })}
                    className="w-full rounded border border-[var(--line)] bg-[var(--card)] px-2 py-1"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={settings.BodySerif}
                    onChange={(e) => {
                      const useSerif = e.target.checked;
                      onUpdateSettings({
                        BodySerif: useSerif,
                        FontName: useSerif ? 'Noto Serif KR' : 'Pretendard',
                      });
                    }}
                  />
                  본문 명조체 우선
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={settings.STextNewLine}
                    onChange={(e) => onUpdateSettings({ STextNewLine: e.target.checked })}
                  />
                  절 번호 다음 줄바꿈
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={settings.IsBookShow}
                    onChange={(e) => onUpdateSettings({ IsBookShow: e.target.checked })}
                  />
                  절 앞에 책명 표시
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={settings.IsChapterShow}
                    onChange={(e) => onUpdateSettings({ IsChapterShow: e.target.checked })}
                  />
                  절 앞에 장 번호 표시
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--ink-soft)]">절 번호 괄호</span>
                  <select
                    value={settings.BCVPTS}
                    onChange={(e) => onUpdateSettings({ BCVPTS: e.target.value })}
                    className="w-full rounded border border-[var(--line)] bg-[var(--card)] px-2 py-1"
                  >
                    {PTS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--ink-soft)]">번호 서식</span>
                  <select
                    value={settings.iVerseNumKind}
                    onChange={(e) =>
                      onUpdateSettings({ iVerseNumKind: Number(e.target.value) })
                    }
                    className="w-full rounded border border-[var(--line)] bg-[var(--card)] px-2 py-1"
                  >
                    <option value={0}>위첨자 (1)</option>
                    <option value={1}>소괄호 (1)</option>
                    <option value={2}>대괄호 [1]</option>
                  </select>
                </label>
              </div>
            </section>

            <section className="space-y-2 rounded-lg border border-[var(--line)] bg-[var(--paper)] p-3">
              <h3 className="font-bold text-[var(--navy)]">창 배경색 (1~4열 주창)</h3>
              <div className="space-y-2">
                {(['BackColor1', 'BackColor3', 'BackColor5', 'BackColor7'] as (keyof AppSettings)[]).map((key, idx) => {
                  const current = String(settings[key] || DEFAULT_SETTINGS[key]);
                  return (
                    <div key={key} className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[var(--ink-soft)]">{idx + 1}열 주창</span>
                      <div className="flex gap-1">
                        {BACK_SWATCHES.map((sw) => (
                          <button
                            key={sw}
                            type="button"
                            onClick={() => onUpdateSettings({ [key]: sw })}
                            style={{ backgroundColor: sw }}
                            className={`h-5 w-5 rounded border ${
                              current.toLowerCase() === sw
                                ? 'border-[var(--navy)] ring-2 ring-[var(--gold)]'
                                : 'border-[var(--line)]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <button
              type="button"
              onClick={() =>
                onDialog({
                  kind: 'confirm',
                  title: '설정 기본값 복원',
                  message: '모든 화면·글꼴·열 배치를 기본값으로 되돌리시겠습니까?',
                  onConfirm: onResetSettings,
                })
              }
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] py-2 font-semibold text-[var(--navy)] hover:bg-[var(--night-2)]"
            >
              설정 기본값으로 되돌리기
            </button>
          </div>
        )}

        {/* 6. HELP */}
        {tool === 'help' && (
          <div className="space-y-4 leading-relaxed">
            <p className="text-[var(--ink)]">
              <b className="text-[var(--navy)]">이음성경</b> — 성경 다중 역본 비교, 원어 스트롱 코드
              사전, 구절별 지식 팩, 설교 캘린더, 한글/마크다운/PDF 문서 작업실, 구속사 타임라인을
              하나로 잇는 통합 성경 연구 앱입니다.
            </p>

            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--paper)] text-left text-[var(--navy)]">
                  <th className="px-2.5 py-2">기능</th>
                  <th className="px-2.5 py-2">단축키</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-soft)]">
                <tr>
                  <td className="px-2.5 py-1.5">이전 / 다음 절</td>
                  <td className="px-2.5 py-1.5 font-mono">Alt+B / Alt+N · ← / →</td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5">이전 / 다음 장</td>
                  <td className="px-2.5 py-1.5 font-mono">Alt+Y / Alt+U · PgUp / PgDn</td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5">성경절 선택 창</td>
                  <td className="px-2.5 py-1.5 font-mono">Alt+K</td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5">직접 입력 (예: 잠 7:9)</td>
                  <td className="px-2.5 py-1.5 font-mono">Alt+D 후 Enter</td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5">성구 · 원어코드 검색</td>
                  <td className="px-2.5 py-1.5 font-mono">F6 / F7</td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5">성경절 추출</td>
                  <td className="px-2.5 py-1.5 font-mono">F8</td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5">환경 설정</td>
                  <td className="px-2.5 py-1.5 font-mono">F11</td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5">원어코드 입력</td>
                  <td className="px-2.5 py-1.5 font-mono">Ctrl+G 후 Enter</td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5">2~4열 표시 토글</td>
                  <td className="px-2.5 py-1.5 font-mono">Alt+2 / Alt+3 / Alt+4</td>
                </tr>
              </tbody>
            </table>

            <div>
              <h4 className="mb-1.5 font-bold text-[var(--navy)]">데이터 스키마</h4>
              <pre className="overflow-x-auto rounded-lg bg-[var(--paper)] p-3 font-mono text-[11px] text-[var(--ink)] border border-[var(--line-soft)]">
                {`bible  (book, chapter, verse, btext)  ← .bdb .cdb .sdb
lexicon(scode, dtext)                 ← .dct  (dtext = 원어^뜻)`}
              </pre>
            </div>
            <p className="text-[11.5px] text-[var(--ink-soft)]">
              보유하신 성경·주석·사전 SQLite 파일을 <b>데이터 파일 등록</b>에서 드래그해 추가하면
              브라우저 내부에서만 처리되어 외부 서버로 전송되지 않습니다.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
