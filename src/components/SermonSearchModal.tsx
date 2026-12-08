import { useState } from 'react';
import { FileEdit, FolderSearch, Search, X } from 'lucide-react';
import type { SermonItem } from '../types/bible';
import { readHwpxBytes } from '../utils/docParsers';

interface SearchHitRow {
  title: string;
  date: string;
  src: string;
  text: string;
  count: number;
  sermon?: SermonItem;
}

interface SermonSearchModalProps {
  open: boolean;
  sermons: SermonItem[];
  sermonDirHandle: FileSystemDirectoryHandle | null;
  onClose: () => void;
  onPickSermonDir: () => Promise<FileSystemDirectoryHandle | null>;
  onOpenInOffice: (item: SermonItem) => void;
  onNotify: (msg: string, kind?: 'info' | 'warn') => void;
}

export function SermonSearchModal({
  open,
  sermons,
  sermonDirHandle,
  onClose,
  onPickSermonDir,
  onOpenInOffice,
  onNotify,
}: SermonSearchModalProps) {
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<SearchHitRow[]>([]);
  const [selectedHitIdx, setSelectedHitIdx] = useState(0);
  const [searching, setSearching] = useState(false);

  if (!open) return null;

  const runIntegratedSearch = async () => {
    const kw = searchQ.trim();
    if (!kw) {
      onNotify('검색할 단어를 입력하세요.', 'warn');
      return;
    }
    setSearching(true);
    const re = new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const hits: SearchHitRow[] = [];

    for (const it of sermons) {
      const text = it.doc?.trim() || `${it.title}\n${it.book} ${it.ch}:${it.vs}`;
      const m = text.match(re);
      if (m && m.length > 0) {
        hits.push({
          title: it.title || '제목 없는 설교',
          date: it.date || '',
          src: '설교 기록',
          text,
          count: m.length,
          sermon: it,
        });
      }
    }

    if (sermonDirHandle) {
      const scanDir = async (dir: FileSystemDirectoryHandle, prefix: string) => {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          for await (const [name, handle] of (dir as any).entries()) {
            if (handle.kind === 'directory') {
              await scanDir(handle, `${prefix}${name}/`);
            } else if (/\.hwpx$/i.test(name)) {
              try {
                const file = await handle.getFile();
                const txt = await readHwpxBytes(await file.arrayBuffer());
                const m = txt.match(re);
                if (m && m.length > 0) {
                  hits.push({
                    title: name.replace(/\.hwpx$/i, ''),
                    date: prefix || '이음설교 폴더',
                    src: '폴더 .hwpx',
                    text: txt,
                    count: m.length,
                  });
                }
              } catch {
                // skip unreadable hwpx
              }
            }
          }
        } catch {
          // permission or read error
        }
      };
      await scanDir(sermonDirHandle, '');
    }

    setSearchResults(hits);
    setSelectedHitIdx(0);
    setSearching(false);
  };

  const activeHit = searchResults[selectedHitIdx];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--card)] shadow-2xl">
        <header className="flex shrink-0 items-center justify-between border-b border-[var(--line-soft)] bg-[var(--paper)] px-4 py-3">
          <h3 className="text-sm font-bold text-[var(--navy)]">설교문 통합 검색</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded p-1 text-[var(--ink-soft)] hover:bg-[var(--night-2)]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--line-soft)] bg-[var(--night)] px-4 py-2.5">
          <input
            type="text"
            autoFocus
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void runIntegratedSearch()}
            placeholder="설교 기록과 연결된 이음설교 폴더(.hwpx)에서 단어 검색"
            className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={() => void runIntegratedSearch()}
            disabled={searching}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--navy)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--navy-soft)] disabled:opacity-50"
          >
            <Search className="h-3.5 w-3.5" /> {searching ? '검색 중...' : '검색'}
          </button>
          {'showDirectoryPicker' in window && (
            <button
              type="button"
              onClick={() => void onPickSermonDir()}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--paper)]"
            >
              <FolderSearch className="h-3.5 w-3.5" />
              {sermonDirHandle ? `폴더: ${sermonDirHandle.name}` : '설교 폴더 연결'}
            </button>
          )}
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--line-soft)] overflow-hidden">
          <div className="min-h-0 overflow-y-auto p-3 space-y-1.5">
            {searchResults.length === 0 ? (
              <p className="py-12 text-center text-xs text-[var(--ink-soft)]">
                검색어를 입력하거나 오피스에서 설교 원고를 작성해 보세요.
              </p>
            ) : (
              searchResults.map((r, i) => (
                <button
                  key={`${r.title}-${i}`}
                  type="button"
                  onClick={() => setSelectedHitIdx(i)}
                  className={`w-full rounded-lg border p-2.5 text-left text-xs ${
                    selectedHitIdx === i
                      ? 'border-[var(--gold)] bg-[var(--gold-soft)]/50'
                      : 'border-[var(--line-soft)] bg-[var(--paper)] hover:bg-[var(--night-2)]'
                  }`}
                >
                  <div className="font-bold text-[var(--navy)]">{r.title}</div>
                  <div className="mt-0.5 text-[11px] text-[var(--ink-soft)] tabular-nums">
                    {r.date} · {r.src} · 일치 {r.count}회
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="flex min-h-0 flex-col overflow-hidden bg-[var(--paper)]">
            {activeHit?.sermon && (
              <div className="flex shrink-0 items-center justify-between border-b border-[var(--line-soft)] px-3 py-2 text-xs">
                <span className="truncate font-bold text-[var(--navy)]">{activeHit.title}</span>
                <button
                  type="button"
                  onClick={() => {
                    onOpenInOffice(activeHit.sermon!);
                    onClose();
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded bg-[var(--navy)] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[var(--navy-soft)]"
                >
                  <FileEdit className="h-3 w-3" /> 오피스에서 열기
                </button>
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto p-4 text-xs leading-relaxed whitespace-pre-wrap">
              {activeHit ? (
                activeHit.text
              ) : (
                <span className="text-[var(--ink-soft)]">
                  선택된 본문 미리보기가 여기에 표시됩니다.
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
