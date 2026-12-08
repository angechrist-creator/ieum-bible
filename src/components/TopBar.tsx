import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eraser,
  Highlighter,
  Star,
  Underline,
} from 'lucide-react';
import { Bibleinfo } from '../data/bibleInfo';
import type { AppMode, BiblePos } from '../types/bible';
import type { BcvAnchorRect } from './BcvPopover';

const HL_COLORS = [
  ['#fff09a', '노랑'],
  ['#c8f0a8', '초록'],
  ['#bfe3ff', '하늘'],
  ['#ffc9d8', '분홍'],
  ['#ffd6a8', '주황'],
];

const UL_COLORS = [
  ['#d64541', '빨강'],
  ['#2b6cb0', '파랑'],
  ['#2f855a', '초록'],
  ['#b7791f', '황금'],
  ['#7048b6', '보라'],
];

interface TopBarProps {
  mode: AppMode;
  pos: BiblePos;
  scode: string;
  hasPackData: boolean;
  onSetMode: (m: AppMode) => void;
  onOpenBcvPopover: (rect: BcvAnchorRect) => void;
  onPriorChapter: () => void;
  onPriorVerse: () => void;
  onNextVerse: () => void;
  onNextChapter: () => void;
  onDirectInput: (val: string) => void;
  onChangeSCode: (code: string) => void;
  onApplyMark: (type: 'hl' | 'ul', color: string) => void;
  onClearMarks: () => void;
  onOpenSheet: () => void;
  directInputRef: React.RefObject<HTMLInputElement | null>;
  scodeInputRef: React.RefObject<HTMLInputElement | null>;
}

export function TopBar({
  mode,
  pos,
  scode,
  hasPackData,
  onSetMode,
  onOpenBcvPopover,
  onPriorChapter,
  onPriorVerse,
  onNextVerse,
  onNextChapter,
  onDirectInput,
  onChangeSCode,
  onApplyMark,
  onClearMarks,
  onOpenSheet,
  directInputRef,
  scodeInputRef,
}: TopBarProps) {
  const [directVal, setDirectVal] = useState('');
  const [codeVal, setCodeVal] = useState(scode);
  const [openPal, setOpenPal] = useState<{ kind: 'hl' | 'ul'; top: number; left: number } | null>(
    null
  );
  const palWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCodeVal(scode);
  }, [scode]);

  useEffect(() => {
    if (!openPal) return;
    const onDown = (e: MouseEvent) => {
      if (palWrapRef.current && !palWrapRef.current.contains(e.target as Node)) {
        setOpenPal(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [openPal]);

  const tabs: { id: AppMode; label: string }[] = [
    { id: 'bible', label: '이음성경' },
    { id: 'apocrypha', label: '외경' },
    { id: 'sermon', label: '이음설교' },
    { id: 'office', label: '이음오피스' },
    { id: 'timeline', label: '성경타임라인' },
  ];

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 overflow-x-auto bg-[var(--navy)] px-3 text-white shadow-sm">
      {/* Brand + Mode Tabs */}
      <div className="flex shrink-0 items-center gap-2">
        <div className="flex shrink-0 items-center gap-1.5 pr-1">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--gold)]" />
          <span className="whitespace-nowrap font-serif text-[15px] font-bold tracking-tight text-white">
            이음성경
          </span>
        </div>

        <nav className="flex shrink-0 items-center gap-1 rounded-lg bg-[var(--navy-soft)] p-0.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSetMode(t.id)}
              className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                mode === t.id
                  ? 'bg-[var(--gold)] text-white shadow-xs'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Bible Controls */}
      {mode === 'bible' && (
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Chapter / Verse Navigation */}
          <div className="flex shrink-0 items-center rounded-lg bg-white/10 p-0.5">
            <button
              type="button"
              onClick={onPriorChapter}
              title="이전 장 (PgUp)"
              className="rounded p-1 text-white/85 hover:bg-white/15 hover:text-white"
            >
              <ChevronsLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onPriorVerse}
              title="이전 절 (←)"
              className="rounded p-1 text-white/85 hover:bg-white/15 hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={(e) => onOpenBcvPopover(e.currentTarget.getBoundingClientRect())}
              className="mx-0.5 flex items-center gap-1 whitespace-nowrap rounded bg-white px-2.5 py-0.5 text-xs font-bold text-[var(--navy)] tabular-nums hover:bg-[var(--gold-soft)]"
              title="성경 · 장 · 절 선택 (Alt+K)"
            >
              <span>
                {Bibleinfo.getFullBookName(pos.b)} {pos.c + 1}:{pos.v + 1}
              </span>
            </button>

            {hasPackData && (
              <button
                type="button"
                onClick={onOpenSheet}
                title="선택 구절 지식 카드 열기"
                className="mr-0.5 flex items-center gap-0.5 whitespace-nowrap rounded bg-[var(--gold)] px-1.5 py-0.5 text-[11px] font-bold text-white hover:opacity-90"
              >
                <Star className="h-3 w-3 fill-white" />
                <span>해설</span>
              </button>
            )}

            <button
              type="button"
              onClick={onNextVerse}
              title="다음 절 (→)"
              className="rounded p-1 text-white/85 hover:bg-white/15 hover:text-white"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onNextChapter}
              title="다음 장 (PgDn)"
              className="rounded p-1 text-white/85 hover:bg-white/15 hover:text-white"
            >
              <ChevronsRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Direct Input */}
          <input
            ref={directInputRef}
            type="text"
            value={directVal}
            onChange={(e) => setDirectVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onDirectInput(directVal);
              }
            }}
            placeholder="잠 7:9 · Enter"
            title="구절 직접 입력 (Alt+D)"
            className="w-28 shrink-0 rounded-md border border-white/20 bg-white/10 px-2 py-1 text-xs text-white placeholder:text-white/55 focus:bg-white focus:text-[var(--navy)] focus:placeholder:text-[var(--ink-soft)]"
          />

          {/* Highlighter & Underline */}
          <div ref={palWrapRef} className="relative flex shrink-0 items-center gap-1">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                if (openPal?.kind === 'hl') {
                  setOpenPal(null);
                  return;
                }
                const r = e.currentTarget.getBoundingClientRect();
                setOpenPal({
                  kind: 'hl',
                  top: r.bottom + 6,
                  left: Math.max(8, Math.min(r.left, window.innerWidth - 180)),
                });
              }}
              title="선택한 성경 구절에 형광펜 표시"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-white/20 bg-white/10 px-2 py-1 text-xs font-medium text-white hover:bg-white/20"
            >
              <Highlighter className="h-3.5 w-3.5 text-[#fff09a]" />
              <span>형광</span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                if (openPal?.kind === 'ul') {
                  setOpenPal(null);
                  return;
                }
                const r = e.currentTarget.getBoundingClientRect();
                setOpenPal({
                  kind: 'ul',
                  top: r.bottom + 6,
                  left: Math.max(8, Math.min(r.left, window.innerWidth - 180)),
                });
              }}
              title="선택한 성경 구절에 밑줄 표시"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-white/20 bg-white/10 px-2 py-1 text-xs font-medium text-white hover:bg-white/20"
            >
              <Underline className="h-3.5 w-3.5 text-[#bfe3ff]" />
              <span>밑줄</span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onClearMarks();
              }}
              title="선택 영역 형광펜·밑줄 지우기"
              className="inline-flex shrink-0 items-center rounded-md border border-white/20 bg-white/10 p-1 text-white/85 hover:bg-white/20 hover:text-white"
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>

            {openPal && (
              <div
                style={{ top: `${openPal.top}px`, left: `${openPal.left}px` }}
                className="fixed z-50 flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] p-2 shadow-xl"
              >
                {(openPal.kind === 'hl' ? HL_COLORS : UL_COLORS).map(([color, label]) => (
                  <button
                    key={color}
                    type="button"
                    title={label}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onApplyMark(openPal.kind, color);
                      setOpenPal(null);
                    }}
                    style={{ backgroundColor: color }}
                    className="h-5 w-5 rounded border border-black/15 transition-transform hover:scale-110"
                  />
                ))}
              </div>
            )}
          </div>

          {/* Strong's Code Control */}
          <input
            ref={scodeInputRef}
            type="text"
            value={codeVal}
            onChange={(e) => setCodeVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onChangeSCode(codeVal);
              }
            }}
            placeholder="H1"
            title="원어코드 입력 (Ctrl+G)"
            className="w-20 shrink-0 rounded-md border border-white/20 bg-white/10 px-2 py-1 text-center font-mono text-xs font-bold text-white placeholder:text-white/55 focus:bg-white focus:text-[var(--navy)] focus:placeholder:text-[var(--ink-soft)]"
          />
        </div>
      )}
    </header>
  );
}
