import { memo, useEffect, useMemo, useRef } from 'react';
import { BookOpen, Link2, Link2Off, Rows2 } from 'lucide-react';
import {
  Bibleinfo,
  bcvLabel,
  displayName,
  getChapterRows,
  getStoreNames,
  HIDE_NAMES,
  KINDS,
  storageName,
  wrapPTS,
} from '../data/bibleInfo';
import type {
  AppSettings,
  BiblePos,
  ColumnLetter,
  DataStoreState,
  IeumPack,
  MarksMap,
  PaneId,
  PaneKind,
  VerseMark,
} from '../types/bible';
import {
  getBookIdByIndex,
  type SharedPackRegistry,
  type UnifiedChapterPack,
} from '../utils/packLoader';
import { codeToHtml, lexiconToHtml, parsingToHtml, txtToHtml } from '../utils/textRender';
import type { BcvAnchorRect } from './BcvPopover';
import { getPackFor, KnowledgePanel } from './KnowledgeSheet';

export function getTextOffsetWithin(root: Node, targetNode: Node, targetOffset: number): number {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  let off = 0;
  let n: Node | null;
  while ((n = walker.nextNode())) {
    if (n === targetNode) return off + targetOffset;
    off += n.nodeValue?.length ?? 0;
  }
  return off;
}

function wrapRangeInElement(
  root: HTMLElement,
  s: number,
  e: number,
  type: 'hl' | 'ul',
  color: string
) {
  if (e <= s) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  const runs: { node: Text; s: number; e: number }[] = [];
  let off = 0;
  let n: Node | null;
  while ((n = walker.nextNode())) {
    const len = n.nodeValue?.length ?? 0;
    const ns = off;
    const ne = off + len;
    if (ne > s && ns < e) {
      runs.push({ node: n as Text, s: Math.max(0, s - ns), e: Math.min(len, e - ns) });
    }
    off = ne;
    if (off >= e) break;
  }
  for (let i = runs.length - 1; i >= 0; i--) {
    const r = runs[i];
    if (r.e <= r.s) continue;
    try {
      const range = document.createRange();
      range.setStart(r.node, r.s);
      range.setEnd(r.node, r.e);
      const span = document.createElement('span');
      if (type === 'hl') {
        span.className = 'rounded-[2px] px-[1px]';
        span.style.backgroundColor = color;
      } else {
        span.style.textDecoration = 'underline';
        span.style.textDecorationColor = color;
        span.style.textDecorationThickness = '2px';
        span.style.textUnderlineOffset = '3px';
      }
      range.surroundContents(span);
    } catch {
      // ignore cross-element split edge case
    }
  }
}

interface VerseRowProps {
  paneId: PaneId;
  pos: BiblePos;
  verseIdx: number;
  text: string;
  isCurrent: boolean;
  isSdb: boolean;
  isParsing: boolean;
  hasPackData: boolean;
  settings: AppSettings;
  marks: VerseMark[];
  onSelectVerse: (paneId: PaneId, verseIdx: number, openSheetIfData: boolean) => void;
  onSelectCode: (code: string) => void;
  onJumpRef?: (b: number, c: number, v: number) => void;
  onPrefetchChapter?: (b: number, c: number) => void;
}

const EMPTY_MARKS: VerseMark[] = [];

const VerseRow = memo(function VerseRow({
  paneId,
  pos,
  verseIdx,
  text,
  isCurrent,
  isSdb,
  isParsing,
  hasPackData,
  settings,
  marks,
  onSelectVerse,
  onSelectCode,
  onJumpRef,
  onPrefetchChapter,
}: VerseRowProps) {
  const bodyRef = useRef<HTMLSpanElement>(null);

  const html = useMemo(() => {
    if (isParsing) return parsingToHtml(text, pos.b >= 39);
    if (isSdb) return codeToHtml(text);
    return txtToHtml(text);
  }, [isParsing, isSdb, pos.b, text]);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    el.innerHTML = html;
    for (const m of marks) {
      wrapRangeInElement(el, m.s, m.e, m.t, m.c);
    }
  }, [html, marks]);

  const labelText = wrapPTS(
    bcvLabel(pos.b, pos.c, verseIdx, settings),
    settings.BCVPTS
  );

  const verseNumKind = settings.iVerseNumKind;
  const breakAfterNum = settings.STextNewLine;
  const indentPx = (Number(settings.IndentVerse) || 0) * 8;

  return (
    <div
      id={`${paneId}V${verseIdx}`}
      data-verse-key={`${pos.b}:${pos.c}:${verseIdx}`}
      onMouseOver={(e) => {
        if (!onPrefetchChapter) return;
        const rawTarget = e.target as Node;
        const elTarget =
          rawTarget.nodeType === Node.ELEMENT_NODE
            ? (rawTarget as HTMLElement)
            : rawTarget.parentElement;
        const xrefTarget = elTarget?.closest<HTMLElement>('.xref');
        if (xrefTarget?.dataset.ref) {
          const [rb, rc] = xrefTarget.dataset.ref.split(':').map(Number);
          if (Number.isInteger(rb) && Number.isInteger(rc)) {
            onPrefetchChapter(rb, rc);
          }
        }
      }}
      onClick={(e) => {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
          const container = sel.getRangeAt(0).commonAncestorContainer;
          const host =
            container.nodeType === Node.ELEMENT_NODE
              ? (container as Element)
              : container.parentElement;
          if (host?.closest('#bible-grid')) return;
        }
        const rawTarget = e.target as Node;
        const elTarget =
          rawTarget.nodeType === Node.ELEMENT_NODE
            ? (rawTarget as HTMLElement)
            : rawTarget.parentElement;
        const strongTarget = elTarget?.closest<HTMLElement>('.strong');
        if (strongTarget?.dataset.code) {
          onSelectCode(strongTarget.dataset.code);
          return;
        }
        const xrefTarget = elTarget?.closest<HTMLElement>('.xref');
        if (xrefTarget?.dataset.ref) {
          const [rb, rc, rv] = xrefTarget.dataset.ref.split(':').map(Number);
          if (Number.isInteger(rb) && Number.isInteger(rc) && Number.isInteger(rv)) {
            e.stopPropagation();
            onJumpRef?.(rb, rc, rv);
            return;
          }
        }
        onSelectVerse(paneId, verseIdx, hasPackData);
      }}
      style={{
        paddingLeft: `${indentPx}px`,
        lineHeight: isParsing ? settings.HGPLineHeight : settings.LineHeight,
        fontSize: `${settings.FontSize}pt`,
      }}
      className={`vrow relative cursor-pointer rounded-md px-2 py-1 transition-colors ${
        isCurrent
          ? 'vrow-cur bg-[var(--gold-soft)]/70'
          : 'hover:bg-black/[0.03]'
      } ${hasPackData ? 'hasdata' : ''}`}
    >
      <span
        className={`mr-1.5 font-sans font-bold select-none tabular-nums ${
          isCurrent ? 'text-[var(--gold)]' : 'text-[var(--blue)]'
        } ${
          verseNumKind === 0
            ? 'align-super text-[0.72em]'
            : verseNumKind === 1
              ? 'text-[0.85em]'
              : 'text-[0.85em]'
        }`}
      >
        {verseNumKind === 2 ? `[${labelText}]` : verseNumKind === 1 ? `(${labelText})` : labelText}
      </span>
      {breakAfterNum && <br />}
      <span
        ref={bodyRef}
        data-verse-body="1"
        className={`font-body-dynamic break-words ${
          hasPackData && settings.ShowBottomKnowledgeSheet
            ? 'underline decoration-dotted decoration-[var(--gold)]/60 underline-offset-4'
            : ''
        }`}
      />
    </div>
  );
});

interface BibleStageProps {
  store: DataStoreState;
  settings: AppSettings;
  pos: BiblePos;
  scode: string;
  marks: MarksMap;
  packs: Record<string, IeumPack>;
  unifiedBooks?: Record<string, Record<string, UnifiedChapterPack>>;
  sharedRegistry?: SharedPackRegistry | null;
  onEnsureBookPack?: (bookIndex: number) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSelectVerse: (b: number, c: number, v: number, openSheetIfData: boolean) => void;
  onSelectCode: (code: string) => void;
  onJumpRef?: (b: number, c: number, v: number) => void;
  onPrefetchChapter?: (b: number, c: number) => void;
  onOpenBcvPopover: (target: 'main' | PaneId, rect: BcvAnchorRect, current: BiblePos) => void;
  panePositions: Record<PaneId, BiblePos>;
  loadingChapters?: Record<string, boolean>;
  loadingCodes?: Record<string, boolean>;
  onUpdatePanePos: (paneId: PaneId, next: BiblePos) => void;
  onOpenTool: (tool: 'data') => void;
}

const COLS: ColumnLetter[] = ['A', 'B', 'C', 'D'];
const PANE_BG_KEY: Record<PaneId, keyof AppSettings> = {
  A1: 'BackColor1',
  A2: 'BackColor2',
  B1: 'BackColor3',
  B2: 'BackColor4',
  C1: 'BackColor5',
  C2: 'BackColor6',
  D1: 'BackColor7',
  D2: 'BackColor8',
};

export function BibleStage({
  store,
  settings,
  pos,
  scode,
  marks,
  packs,
  unifiedBooks,
  sharedRegistry,
  onEnsureBookPack,
  onUpdateSettings,
  onSelectVerse,
  onSelectCode,
  onJumpRef,
  onPrefetchChapter,
  onOpenBcvPopover,
  panePositions,
  loadingChapters = {},
  loadingCodes = {},
  onUpdatePanePos,
  onOpenTool,
}: BibleStageProps) {
  const paneRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const lastScrolledKeyRef = useRef<Record<string, string>>({});
  const lastScrolledBCRef = useRef<Record<string, string>>({});
  const lastSnapshotRef = useRef<
    Record<
      string,
      {
        activeName: string;
        pPos: BiblePos;
        rows: Record<number, string>;
        isSdb: boolean;
        isParsing: boolean;
        verseCount: number;
      }
    >
  >({});

  const visibleCols = COLS.filter((col) => {
    if (col === 'A') return true;
    if (col === 'B') return settings.ColumnBShow;
    if (col === 'C') return settings.ColumnCShow;
    return settings.ColumnDShow;
  });

  // Ensure book packs are loaded for any visible '성경배경' pane (including pinned/unsynced panes)
  useEffect(() => {
    if (!onEnsureBookPack) return;
    for (const col of visibleCols) {
      const twoRows = Boolean(settings[`ColumnRows2${col}` as keyof AppSettings]);
      const paneList: PaneId[] = twoRows
        ? [`${col}1` as PaneId, `${col}2` as PaneId]
        : [`${col}1` as PaneId];
      for (const pid of paneList) {
        const kind = settings[`ColumnKind${pid}` as keyof AppSettings] as PaneKind;
        if (kind !== '성경배경') continue;
        const syncKey = `ColumnSync${pid}` as keyof AppSettings;
        const targetPos = settings[syncKey] ? pos : panePositions[pid] || pos;
        const bid = getBookIdByIndex(targetPos.b);
        if (bid && !unifiedBooks?.[bid]) {
          onEnsureBookPack(targetPos.b);
        }
      }
    }
  }, [
    pos,
    panePositions,
    unifiedBooks,
    onEnsureBookPack,
    settings.ColumnBShow,
    settings.ColumnCShow,
    settings.ColumnDShow,
    settings.ColumnRows2A,
    settings.ColumnRows2B,
    settings.ColumnRows2C,
    settings.ColumnRows2D,
    settings.ColumnSyncA1,
    settings.ColumnSyncA2,
    settings.ColumnSyncB1,
    settings.ColumnSyncB2,
    settings.ColumnSyncC1,
    settings.ColumnSyncC2,
    settings.ColumnSyncD1,
    settings.ColumnSyncD2,
    settings.ColumnKindA1,
    settings.ColumnKindA2,
    settings.ColumnKindB1,
    settings.ColumnKindB2,
    settings.ColumnKindC1,
    settings.ColumnKindC2,
    settings.ColumnKindD1,
    settings.ColumnKindD2,
  ]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      for (const col of visibleCols) {
        const twoRows = Boolean(settings[`ColumnRows2${col}` as keyof AppSettings]);
        const paneList: PaneId[] = twoRows ? [`${col}1` as PaneId, `${col}2` as PaneId] : [`${col}1` as PaneId];
        for (const pid of paneList) {
          const kind = settings[`ColumnKind${pid}` as keyof AppSettings] as PaneKind;
          if (kind === '원어사전' || kind === '성경배경') continue;
          const saveKey = `ColumnSave${pid}` as keyof AppSettings;
          const syncKey = `ColumnSync${pid}` as keyof AppSettings;
          const names = getStoreNames(store, kind).filter((n) => !HIDE_NAMES.includes(n));
          const savedName = storageName(String(settings[saveKey] || ''), store.bible);
          const activeName = names.includes(savedName) ? savedName : names[0] || '';
          const targetPos = settings[syncKey] ? pos : panePositions[pid] || pos;
          const rows = activeName ? getChapterRows(store, activeName, targetPos.b, targetPos.c) : null;
          if (!rows || rows[targetPos.v] == null) continue;

          const scrollKey = `${activeName}:${targetPos.b}:${targetPos.c}:${targetPos.v}`;
          if (lastScrolledKeyRef.current[pid] === scrollKey) continue;

          const el = document.getElementById(`${pid}V${targetPos.v}`);
          const container = paneRefs.current[pid];
          if (!el || !container) continue;

          const bcKey = `${targetPos.b}:${targetPos.c}`;
          const chapterChanged = lastScrolledBCRef.current[pid] !== bcKey;
          lastScrolledKeyRef.current[pid] = scrollKey;
          lastScrolledBCRef.current[pid] = bcKey;

          const er = el.getBoundingClientRect();
          const cr = container.getBoundingClientRect();
          if (chapterChanged || er.top < cr.top + 8 || er.bottom > cr.bottom - 8) {
            el.scrollIntoView({
              block: 'center',
              behavior: chapterChanged ? 'auto' : 'smooth',
            });
          }
        }
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [
    pos,
    panePositions,
    store,
    settings.ColumnBShow,
    settings.ColumnCShow,
    settings.ColumnDShow,
    settings.ColumnRows2A,
    settings.ColumnRows2B,
    settings.ColumnRows2C,
    settings.ColumnRows2D,
    settings.ColumnSyncA1,
    settings.ColumnSyncA2,
    settings.ColumnSyncB1,
    settings.ColumnSyncB2,
    settings.ColumnSyncC1,
    settings.ColumnSyncC2,
    settings.ColumnSyncD1,
    settings.ColumnSyncD2,
    settings.ColumnKindA1,
    settings.ColumnKindA2,
    settings.ColumnKindB1,
    settings.ColumnKindB2,
    settings.ColumnKindC1,
    settings.ColumnKindC2,
    settings.ColumnKindD1,
    settings.ColumnKindD2,
    settings.ColumnSaveA1,
    settings.ColumnSaveA2,
    settings.ColumnSaveB1,
    settings.ColumnSaveB2,
    settings.ColumnSaveC1,
    settings.ColumnSaveC2,
    settings.ColumnSaveD1,
    settings.ColumnSaveD2,
  ]);

  const renderLexiconBody = (storeName: string) => {
    const dict = store.lexicon[storeName];
    const key = scode.trim().toUpperCase();
    const raw = dict?.[key];
    const isH = key.startsWith('H');

    if (!dict) {
      return (
        <div className="p-4 text-xs text-[var(--ink-soft)]">
          사전 데이터가 등록되지 않았습니다.
        </div>
      );
    }
    if (!raw) {
      if (loadingCodes[key]) {
        return (
          <div className="p-4 text-xs text-[var(--gold)] font-semibold">
            {key} 원어 사전을 불러오는 중...
          </div>
        );
      }
      return (
        <div className="p-4 text-xs text-[var(--ink-soft)]">
          <b className="text-[var(--navy)]">{key}</b> 항목이 <b>{displayName(storeName)}</b>에
          없습니다.
        </div>
      );
    }

    const caret = raw.indexOf('^');
    const headword = caret >= 0 ? raw.slice(0, caret).trim() : '';
    const body = caret >= 0 ? raw.slice(caret + 1).trim() : raw;
    const htmlBody = lexiconToHtml(body);

    return (
      <div
        className="p-3 space-y-2"
        onClick={(e) => {
          const strongTarget = (e.target as HTMLElement).closest<HTMLElement>('.strong');
          if (strongTarget?.dataset.code) {
            onSelectCode(strongTarget.dataset.code);
          }
        }}
      >
        <div className="flex flex-wrap items-baseline gap-2 border-b border-[var(--line-soft)] pb-2">
          <span className="rounded bg-[var(--navy)] px-2 py-0.5 text-xs font-mono font-bold text-white">
            {key}
          </span>
          {headword && (
            <span
              className={`${isH ? 'font-heb' : 'font-grk'} font-bold text-[var(--navy)]`}
              style={{
                fontSize: `${isH ? settings.FontSizeHeb : settings.FontSizeGrk}pt`,
              }}
            >
              {headword}
            </span>
          )}
        </div>
        <div
          className="font-body-dynamic leading-relaxed text-[var(--ink)]"
          style={{ fontSize: `${settings.FontSize}pt` }}
          dangerouslySetInnerHTML={{ __html: htmlBody }}
        />
      </div>
    );
  };

  const renderPane = (paneId: PaneId) => {
    const kindKey = `ColumnKind${paneId}` as keyof AppSettings;
    const saveKey = `ColumnSave${paneId}` as keyof AppSettings;
    const syncKey = `ColumnSync${paneId}` as keyof AppSettings;

    const kind = settings[kindKey] as PaneKind;
    const isSync = Boolean(settings[syncKey]);
    const pPos = isSync ? pos : panePositions[paneId] || pos;

    const names = getStoreNames(store, kind).filter((n) => !HIDE_NAMES.includes(n));
    const savedName = storageName(String(settings[saveKey] || ''), store.bible);
    const activeName = names.includes(savedName) ? savedName : names[0] || '';

    const isLex = kind === '원어사전';
    const isBg = kind === '성경배경';
    const isSdb =
      kind === '코드역본' ||
      /strong|원어코드|코드/i.test(activeName) ||
      store.bible[activeName]?.ext === 'sdb';
    const isParsing = /파싱|분해/i.test(activeName);

    const rows = !isLex && !isBg && activeName ? getChapterRows(store, activeName, pPos.b, pPos.c) : null;
    const verseCount = Bibleinfo.getVerseNumber(pPos.b, pPos.c);
    const unifiedBookId = !isLex ? getBookIdByIndex(pPos.b) : null;
    const unifiedChap = unifiedBookId ? unifiedBooks?.[unifiedBookId]?.[String(pPos.c + 1)] : null;
    const pack = !isLex ? getPackFor(packs, pPos.b, pPos.c, unifiedChap) : null;

    if (rows && Object.keys(rows).length > 0) {
      lastSnapshotRef.current[paneId] = {
        activeName,
        pPos,
        rows,
        isSdb,
        isParsing,
        verseCount,
      };
    }

    const isLoadingChap = Boolean(loadingChapters[`${pPos.b}:${pPos.c}`]);
    const fallbackSnap = !rows && isLoadingChap ? lastSnapshotRef.current[paneId] : undefined;
    const displayRows = rows || fallbackSnap?.rows || null;
    const displayPos = rows ? pPos : fallbackSnap?.pPos || pPos;
    const displayVerseCount = rows ? verseCount : fallbackSnap?.verseCount || verseCount;
    const displaySdb = rows ? isSdb : fallbackSnap?.isSdb ?? isSdb;
    const displayParsing = rows ? isParsing : fallbackSnap?.isParsing ?? isParsing;

    const bg = String(settings[PANE_BG_KEY[paneId]] || '#FBF8F0');

    return (
      <section
        key={paneId}
        style={{ backgroundColor: bg }}
        className="flex min-h-0 flex-1 flex-col overflow-hidden border border-[var(--line)] rounded-lg shadow-xs"
      >
        {/* Pane Toolbar */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-[var(--line)] bg-[var(--paper)]/90 px-2 py-1.5">
          <div className="flex items-center gap-1 min-w-0">
            <select
              aria-label={`${paneId} 자료 종류`}
              value={kind}
              onChange={(e) => {
                const nextKind = e.target.value as PaneKind;
                const nextNames = getStoreNames(store, nextKind).filter(
                  (n) => !HIDE_NAMES.includes(n)
                );
                onUpdateSettings({
                  [kindKey]: nextKind,
                  [saveKey]: nextNames[0] || '',
                });
              }}
              className="rounded border border-[var(--line)] bg-[var(--card)] px-1.5 py-0.5 text-[11.5px] font-semibold text-[var(--navy)]"
            >
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>

            {isBg ? (
              <span className="truncate rounded border border-[var(--line-soft)] bg-[var(--night)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-soft)]">
                66권 통합 배경
              </span>
            ) : (
              <select
                aria-label={`${paneId} 역본/사전 선택`}
                value={activeName}
                onChange={(e) => onUpdateSettings({ [saveKey]: e.target.value })}
                className="max-w-[130px] truncate rounded border border-[var(--line)] bg-[var(--card)] px-1.5 py-0.5 text-[11.5px] font-medium text-[var(--ink)]"
              >
                {names.length === 0 ? (
                  <option value="">(미등록)</option>
                ) : (
                  names.map((n) => (
                    <option key={n} value={n}>
                      {displayName(n)}
                    </option>
                  ))
                )}
              </select>
            )}
          </div>

          <div className="flex items-center gap-1">
            {!isLex && (
              <>
                {!isSync && (
                  <button
                    type="button"
                    onClick={(e) => {
                      const r = e.currentTarget.getBoundingClientRect();
                      onOpenBcvPopover(paneId, r, pPos);
                    }}
                    className="rounded border border-[var(--gold)] bg-[var(--gold-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--navy)] tabular-nums"
                  >
                    {Bibleinfo.getShortBookName(pPos.b)} {pPos.c + 1}:{pPos.v + 1}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (isSync) {
                      onUpdatePanePos(paneId, { ...pos });
                    }
                    onUpdateSettings({ [syncKey]: !isSync });
                  }}
                  title={isSync ? '상단 구절과 연동 중 (눌러서 고정)' : '고정됨 (눌러서 연동)'}
                  className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                    isSync
                      ? 'border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)] hover:text-[var(--navy)]'
                      : 'border-[var(--gold)] bg-[var(--gold)] text-white'
                  }`}
                >
                  {isSync ? <Link2 className="h-3 w-3" /> : <Link2Off className="h-3 w-3" />}
                  <span>{isSync ? '연동' : '고정'}</span>
                </button>
              </>
            )}

            {paneId.endsWith('1') && (
              <button
                type="button"
                title="이 열을 2행으로 분할/해제"
                onClick={() => {
                  const col = paneId[0] as ColumnLetter;
                  const rows2Key = `ColumnRows2${col}` as keyof AppSettings;
                  onUpdateSettings({ [rows2Key]: !settings[rows2Key] });
                }}
                className={`rounded border p-1 ${
                  settings[`ColumnRows2${paneId[0] as ColumnLetter}` as keyof AppSettings]
                    ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                    : 'border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)] hover:text-[var(--navy)]'
                }`}
              >
                <Rows2 className="h-3 w-3" />
              </button>
            )}
          </div>
        </header>

        {/* Subtle progress strip while fetching next chapter in background */}
        {isLoadingChap && !rows && (
          <div className="h-0.5 w-full shrink-0 overflow-hidden bg-[var(--line-soft)]">
            <div className="h-full w-1/2 animate-pulse bg-[var(--gold)]" />
          </div>
        )}

        {/* Pane Body */}
        {isBg ? (
          <div id={`body${paneId}`} className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <KnowledgePanel
              bookIndex={pPos.b}
              chapIndex={pPos.c}
              verseOneBased={pPos.v + 1}
              packs={packs}
              unifiedPack={unifiedChap}
              sharedRegistry={sharedRegistry}
              isLoading={Boolean(unifiedBookId && !unifiedBooks?.[unifiedBookId])}
              compact
            />
          </div>
        ) : (
        <div
          id={`body${paneId}`}
          ref={(el) => {
            paneRefs.current[paneId] = el;
          }}
          className="min-h-0 flex-1 overflow-y-auto px-3.5 py-2.5"
        >
          {!activeName ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-[var(--ink-soft)]">
              <BookOpen className="h-6 w-6 text-[var(--stone)]" />
              <p>
                등록된 <b>{kind}</b> 파일이 없습니다.
              </p>
              <button
                type="button"
                onClick={() => onOpenTool('data')}
                className="rounded-md border border-[var(--line)] bg-[var(--card)] px-3 py-1 font-semibold text-[var(--navy)] hover:bg-[var(--night-2)]"
              >
                왼쪽 레일 · 데이터 등록 열기
              </button>
            </div>
          ) : isLex ? (
            renderLexiconBody(activeName)
          ) : !displayRows ? (
            isLoadingChap ? (
              <div className="flex h-full flex-col items-center justify-center gap-1.5 text-center text-xs font-semibold text-[var(--gold)]">
                <p>
                  {Bibleinfo.getFullBookName(pPos.b)} {pPos.c + 1}장 {displayName(activeName)} 데이터를 불러오는 중...
                </p>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-1.5 text-center text-xs text-[var(--ink-soft)]">
                <p className="font-semibold text-[var(--navy)]">
                  {Bibleinfo.getFullBookName(pPos.b)} {pPos.c + 1}장
                </p>
                <p>
                  <b>{displayName(activeName)}</b> 데이터에 해당 장이 없습니다.
                </p>
                <p className="text-[11px] opacity-80">
                  보유하신 .bdb/.cdb/.sdb/.dct 파일을 왼쪽 레일의 <b>데이터</b>에서 등록하면 이 PC 브라우저에 영구 저장됩니다.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenTool('data')}
                  className="mt-1 rounded-md border border-[var(--line)] bg-[var(--card)] px-3 py-1 font-semibold text-[var(--navy)] hover:bg-[var(--night-2)]"
                >
                  데이터 파일 등록 열기
                </button>
              </div>
            )
          ) : (
            <div className={`space-y-0.5 pl-2 transition-opacity ${!rows ? 'opacity-65 pointer-events-none' : 'opacity-100'}`}>
              {Array.from({ length: displayVerseCount }, (_, vIdx) => {
                const txt = displayRows[vIdx];
                if (txt == null) return null;
                const hasPackData = Boolean(pack?.units?.[String(vIdx + 1)]);
                const verseKey = `${displayPos.b}:${displayPos.c}:${vIdx}`;
                return (
                  <VerseRow
                    key={vIdx}
                    paneId={paneId}
                    pos={displayPos}
                    verseIdx={vIdx}
                    text={txt}
                    isCurrent={Boolean(rows) && vIdx === pPos.v}
                    isSdb={displaySdb}
                    isParsing={displayParsing}
                    hasPackData={hasPackData}
                    settings={settings}
                    marks={marks[verseKey] || EMPTY_MARKS}
                    onSelectVerse={(pid, vi, openSheet) => {
                      const syncFlag = Boolean(settings[`ColumnSync${pid}` as keyof AppSettings]);
                      if (!syncFlag) {
                        onUpdatePanePos(pid, { ...pPos, v: vi });
                      } else {
                        onSelectVerse(pPos.b, pPos.c, vi, openSheet);
                      }
                    }}
                    onSelectCode={onSelectCode}
                    onJumpRef={onJumpRef}
                    onPrefetchChapter={onPrefetchChapter}
                  />
                );
              })}
            </div>
          )}
        </div>
        )}
      </section>
    );
  };

  return (
    <main
      id="bible-grid"
      style={{
        gridTemplateColumns: `repeat(${visibleCols.length}, minmax(0, 1fr))`,
      }}
      className="grid h-full min-h-0 flex-1 gap-2 p-2 overflow-hidden"
    >
      {visibleCols.map((col) => {
        const twoRows = Boolean(settings[`ColumnRows2${col}` as keyof AppSettings]);
        const p1 = `${col}1` as PaneId;
        const p2 = `${col}2` as PaneId;
        return (
          <div key={col} className="flex min-h-0 flex-col gap-2 overflow-hidden">
            {renderPane(p1)}
            {twoRows && renderPane(p2)}
          </div>
        );
      })}
    </main>
  );
}
