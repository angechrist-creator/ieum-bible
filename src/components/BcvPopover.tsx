import { useEffect, useRef, useState } from 'react';
import { Bibleinfo } from '../data/bibleInfo';
import type { BiblePos } from '../types/bible';

export interface BcvAnchorRect {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

interface BcvPopoverProps {
  open: boolean;
  initialPos: BiblePos;
  anchorRect: BcvAnchorRect | null;
  onSelect: (pos: BiblePos) => void;
  onPrefetchChapter?: (b: number, c: number) => void;
  onClose: () => void;
}

export function BcvPopover({
  open,
  initialPos,
  anchorRect,
  onSelect,
  onPrefetchChapter,
  onClose,
}: BcvPopoverProps) {
  const [book, setBook] = useState(initialPos.b);
  const [chap, setChap] = useState(initialPos.c);
  const [verse, setVerse] = useState(initialPos.v);
  const [testament, setTestament] = useState<'ALL' | 'OT' | 'NT'>('ALL');
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setBook(initialPos.b);
      setChap(initialPos.c);
      setVerse(initialPos.v);
    }
  }, [open, initialPos.b, initialPos.c, initialPos.v]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('mousedown', onDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const chapCount = Bibleinfo.getChapterNumber(book);
  const safeChap = Math.min(chap, Math.max(0, chapCount - 1));
  const verseCount = Bibleinfo.getVerseNumber(book, safeChap);
  const safeVerse = Math.min(verse, Math.max(0, verseCount - 1));

  const books = Bibleinfo.full
    .map((name, idx) => ({ name, idx }))
    .filter((b) => {
      if (testament === 'OT') return b.idx < 39;
      if (testament === 'NT') return b.idx >= 39;
      return true;
    });

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const popW = Math.min(440, vw - 16);
  const left = anchorRect
    ? Math.max(8, Math.min(anchorRect.left, vw - popW - 8))
    : Math.max(8, (vw - popW) / 2);
  const top = anchorRect
    ? Math.min(anchorRect.bottom + 6, Math.max(56, vh - 360))
    : 64;

  return (
    <div
      ref={popRef}
      style={{ top: `${top}px`, left: `${left}px`, width: `${popW}px` }}
      className="fixed z-40 rounded-xl border border-[var(--line)] bg-[var(--card)] shadow-2xl overflow-hidden"
    >
      <div className="flex items-center justify-between border-b border-[var(--line-soft)] bg-[var(--paper)] px-3 py-2">
        <div className="flex items-center gap-1">
          {(['ALL', 'OT', 'NT'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTestament(t);
                if (t === 'OT' && book >= 39) {
                  setBook(0);
                  setChap(0);
                  setVerse(0);
                } else if (t === 'NT' && book < 39) {
                  setBook(39);
                  setChap(0);
                  setVerse(0);
                }
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                testament === t
                  ? 'bg-[var(--navy)] text-white'
                  : 'text-[var(--ink-soft)] hover:bg-[var(--night-2)]'
              }`}
            >
              {t === 'ALL' ? '전체 66권' : t === 'OT' ? '구약 39권' : '신약 27권'}
            </button>
          ))}
        </div>
        <span className="text-xs font-semibold text-[var(--gold)] tabular-nums">
          {Bibleinfo.getShortBookName(book)} {safeChap + 1}:{safeVerse + 1}
        </span>
      </div>

      <div className="grid grid-cols-[1.55fr_0.75fr_0.75fr] h-64 divide-x divide-[var(--line-soft)]">
        {/* Book column */}
        <div className="overflow-y-auto p-1.5">
          {books.map((item) => (
            <button
              key={item.idx}
              type="button"
              onClick={() => {
                setBook(item.idx);
                setChap(0);
                setVerse(0);
                onPrefetchChapter?.(item.idx, 0);
              }}
              className={`w-full flex items-center justify-between rounded-md px-2 py-1 text-left text-xs transition-colors ${
                book === item.idx
                  ? 'bg-[var(--gold-soft)] font-bold text-[var(--navy)]'
                  : 'text-[var(--ink)] hover:bg-[var(--paper)]'
              }`}
            >
              <span className="truncate">{item.name}</span>
              <span className="text-[10px] text-[var(--ink-soft)] tabular-nums">
                {Bibleinfo.getShortBookName(item.idx)}
              </span>
            </button>
          ))}
        </div>

        {/* Chapter column */}
        <div className="overflow-y-auto p-1.5">
          {Array.from({ length: chapCount }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setChap(i);
                setVerse(0);
                onPrefetchChapter?.(book, i);
              }}
              className={`w-full rounded-md px-2 py-1 text-center text-xs tabular-nums transition-colors ${
                safeChap === i
                  ? 'bg-[var(--gold-soft)] font-bold text-[var(--navy)]'
                  : 'text-[var(--ink)] hover:bg-[var(--paper)]'
              }`}
            >
              {i + 1}장
            </button>
          ))}
        </div>

        {/* Verse column */}
        <div className="overflow-y-auto p-1.5">
          {Array.from({ length: verseCount }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setVerse(i);
                onSelect({ b: book, c: safeChap, v: i });
                onClose();
              }}
              className={`w-full rounded-md px-2 py-1 text-center text-xs tabular-nums transition-colors ${
                safeVerse === i
                  ? 'bg-[var(--navy)] font-bold text-white'
                  : 'text-[var(--ink)] hover:bg-[var(--paper)]'
              }`}
            >
              {i + 1}절
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-[var(--line-soft)] bg-[var(--paper)] px-3 py-2">
        <span className="text-[11px] text-[var(--ink-soft)]">절을 누르면 바로 이동합니다</span>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 text-xs text-[var(--ink-soft)] hover:bg-[var(--night-2)]"
          >
            닫기
          </button>
          <button
            type="button"
            onClick={() => {
              onSelect({ b: book, c: safeChap, v: safeVerse });
              onClose();
            }}
            className="rounded-md bg-[var(--navy)] px-3 py-1 text-xs font-semibold text-white hover:bg-[var(--navy-soft)]"
          >
            이동
          </button>
        </div>
      </div>
    </div>
  );
}
