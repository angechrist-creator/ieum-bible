import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BibleStage, getTextOffsetWithin } from './components/BibleStage';
import { BcvPopover, type BcvAnchorRect } from './components/BcvPopover';
import { ErrorBoundary } from './components/ErrorBoundary';
import { getPackFor, IeumSprite, KnowledgeSheet } from './components/KnowledgeSheet';
import { ModalDialog } from './components/ModalDialog';
import type { OfficePaneDoc } from './components/OfficeStage';
import { Rail } from './components/Rail';
import { TopBar } from './components/TopBar';
import { buildSermonDocText } from './utils/sermonDoc';

const ApocryphaStage = lazy(() =>
  import('./components/ApocryphaStage').then((m) => ({ default: m.ApocryphaStage }))
);
const Drawers = lazy(() =>
  import('./components/Drawers').then((m) => ({ default: m.Drawers }))
);
const OfficeStage = lazy(() =>
  import('./components/OfficeStage').then((m) => ({ default: m.OfficeStage }))
);
const SermonStage = lazy(() =>
  import('./components/SermonStage').then((m) => ({ default: m.SermonStage }))
);
const SermonSearchModal = lazy(() =>
  import('./components/SermonSearchModal').then((m) => ({ default: m.SermonSearchModal }))
);
const TimelineStage = lazy(() =>
  import('./components/TimelineStage').then((m) => ({ default: m.TimelineStage }))
);

const OPTIONAL_GOOGLE_FONTS: Record<string, string> = {
  'Gowun Batang': 'Gowun+Batang:wght@400;700',
  'Gowun Dodum': 'Gowun+Dodum',
  'Nanum Gothic': 'Nanum+Gothic:wght@400;700',
  'Nanum Myeongjo': 'Nanum+Myeongjo:wght@400;700',
  'Noto Sans KR': 'Noto+Sans+KR:wght@400;500;700',
};
const loadedOptionalFonts = new Set<string>();

function ensureOptionalFontLoaded(fontName: string) {
  const family = OPTIONAL_GOOGLE_FONTS[fontName];
  if (!family || loadedOptionalFonts.has(fontName)) return;
  loadedOptionalFonts.add(fontName);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`;
  document.head.appendChild(link);
}

function StageFallback() {
  return (
    <div className="flex flex-1 items-center justify-center bg-[var(--night)] text-xs font-semibold text-[var(--gold)]">
      화면을 불러오는 중...
    </div>
  );
}
import {
  Bibleinfo,
  BOOK_ID_BY_FULL,
  createDemoStore,
  DEFAULT_SETTINGS,
  FONT_OPTIONS,
  parseBCV,
} from './data/bibleInfo';
import type {
  AppDialog,
  AppMode,
  AppSettings,
  BiblePos,
  ColumnLetter,
  DataStoreState,
  DrawerTool,
  IeumPack,
  MarksMap,
  PaneId,
  SermonItem,
} from './types/bible';
import { downloadBlob } from './utils/docParsers';
import {
  clearPersistedDataStore,
  deletePersistedFile,
  loadPersistedDataStore,
  loadPersistedMarks,
  loadPersistedSermons,
  savePersistedFiles,
  savePersistedMarks,
  savePersistedSermons,
  type PersistedBibleRecord,
  type PersistedLexiconRecord,
} from './utils/localDb';
import {
  getBookIdByIndex,
  loadBookPacks,
  loadSharedRegistry,
  type SharedPackRegistry,
  type UnifiedChapterPack,
} from './utils/packLoader';
import { idbGetDirHandle, idbPutDirHandle, safeJsonParse, safeStore } from './utils/storage';

const EMPTY_CUSTOM_PACKS: Record<string, IeumPack> = {};

interface ToastState {
  message: string;
  kind: 'info' | 'warn';
}

interface BcvRequest {
  initial: BiblePos;
  rect: BcvAnchorRect | null;
  onSelect: (pos: BiblePos) => void;
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = safeJsonParse<Partial<AppSettings>>(safeStore.getItem('bethset'), {});
    const merged = { ...DEFAULT_SETTINGS, ...saved };
    if (merged.ColumnSaveB1 === '성경관주' && !safeStore.getItem('bethset.orig.v1')) {
      merged.ColumnSaveB1 = '원어분해';
      safeStore.setItem('bethset.orig.v1', '1');
      safeStore.setItem('bethset', JSON.stringify(merged));
    }
    const removedComm = new Set(['매튜헨리 주석', 'JFB 주석', '틴데일 주석']);
    const saveKeys: (keyof AppSettings)[] = [
      'ColumnSaveA1', 'ColumnSaveA2', 'ColumnSaveB1', 'ColumnSaveB2',
      'ColumnSaveC1', 'ColumnSaveC2', 'ColumnSaveD1', 'ColumnSaveD2',
    ];
    for (const sk of saveKeys) {
      if (removedComm.has(String(merged[sk]))) {
        (merged as Record<string, unknown>)[sk] = sk === 'ColumnSaveB1' ? '원어분해' : '성경관주';
      }
    }
    return merged;
  });

  const [mode, setMode] = useState<AppMode>('bible');
  const [drawerTool, setDrawerTool] = useState<DrawerTool>('');
  const [searchModeInitial, setSearchModeInitial] = useState<'word' | 'code'>('word');

  const [pos, setPos] = useState<BiblePos>(() => ({
    b: settings.Book || 0,
    c: settings.Chapter || 0,
    v: settings.Verse || 0,
  }));
  const [scode, setScode] = useState<string>(() => settings.SCode || 'H1');

  const [panePositions, setPanePositions] = useState<Record<PaneId, BiblePos>>(() => ({
    A1: { b: settings.Book || 0, c: settings.Chapter || 0, v: settings.Verse || 0 },
    A2: { b: settings.Book || 0, c: settings.Chapter || 0, v: settings.Verse || 0 },
    B1: { b: settings.Book || 0, c: settings.Chapter || 0, v: settings.Verse || 0 },
    B2: { b: settings.Book || 0, c: settings.Chapter || 0, v: settings.Verse || 0 },
    C1: { b: settings.Book || 0, c: settings.Chapter || 0, v: settings.Verse || 0 },
    C2: { b: settings.Book || 0, c: settings.Chapter || 0, v: settings.Verse || 0 },
    D1: { b: settings.Book || 0, c: settings.Chapter || 0, v: settings.Verse || 0 },
    D2: { b: settings.Book || 0, c: settings.Chapter || 0, v: settings.Verse || 0 },
  }));

  const [store, setStore] = useState<DataStoreState>(() =>
    safeStore.getItem('ieum.store.cleared') === '1'
      ? { bible: {}, lexicon: {}, files: [] }
      : createDemoStore()
  );
  const [marks, setMarks] = useState<MarksMap>(() =>
    safeJsonParse<MarksMap>(safeStore.getItem('eummarks'), {})
  );
  // Unified 66-book built-in knowledge pack state (lazy loaded per book)
  const [sharedRegistry, setSharedRegistry] = useState<SharedPackRegistry | null>(null);
  const [loadedUnifiedBooks, setLoadedUnifiedBooks] = useState<
    Record<string, Record<string, UnifiedChapterPack>>
  >({});
  const loadingBookIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    void loadSharedRegistry().then((s) => {
      if (s) setSharedRegistry(s);
    });
  }, []);

  const ensureBookPack = useCallback((bookIndex: number) => {
    const bid = getBookIdByIndex(bookIndex);
    if (!bid || loadingBookIdsRef.current.has(bid)) return;
    loadingBookIdsRef.current.add(bid);
    void loadBookPacks(bid)
      .then((bookPacks) => {
        if (!bookPacks) return;
        setLoadedUnifiedBooks((prev) => (prev[bid] ? prev : { ...prev, [bid]: bookPacks }));
      })
      .finally(() => {
        loadingBookIdsRef.current.delete(bid);
      });
  }, []);

  useEffect(() => {
    const bid = getBookIdByIndex(pos.b);
    if (bid && !loadedUnifiedBooks[bid]) {
      ensureBookPack(pos.b);
    }
  }, [pos.b, loadedUnifiedBooks, ensureBookPack]);

  const activeUnifiedPack = useMemo<UnifiedChapterPack | null>(() => {
    const bid = getBookIdByIndex(pos.b);
    if (!bid) return null;
    return loadedUnifiedBooks[bid]?.[String(pos.c + 1)] || null;
  }, [pos.b, pos.c, loadedUnifiedBooks]);

  // Knowledge sheet state
  const [sheetOpen, setSheetOpen] = useState(false);

  // Sermon state
  const [sermons, setSermons] = useState<SermonItem[]>(() => {
    const arr = safeJsonParse<SermonItem[]>(safeStore.getItem('eumsermon'), []);
    return Array.isArray(arr) ? arr : [];
  });
  const [sermonSub, setSermonSub] = useState<'home' | 'list'>('home');
  const [sermonSearchOpen, setSermonSearchOpen] = useState(false);
  const [sermonDirHandle, setSermonDirHandle] = useState<FileSystemDirectoryHandle | null>(null);

  // Office panes state
  const [officePanes, setOfficePanes] = useState<OfficePaneDoc[]>([
    { id: 'pane_init_1', title: '설교문 1', content: '', dirty: false, previewMd: false },
  ]);

  // UI Popovers / Dialogs / Toast
  const [bcvReq, setBcvReq] = useState<BcvRequest | null>(null);
  const [dialog, setDialog] = useState<AppDialog | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const directInputRef = useRef<HTMLInputElement>(null);
  const [dbHydrated, setDbHydrated] = useState(false);

  const notify = useCallback((message: string, kind: 'info' | 'warn' = 'info') => {
    setToast({ message, kind });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      safeStore.setItem('bethset', JSON.stringify(next));
      return next;
    });
  }, []);

  // Apply selected text font to CSS variable + dynamically load optional Google Fonts
  useEffect(() => {
    ensureOptionalFontLoaded(settings.FontName);
    const opt = FONT_OPTIONS.find((f) => f.id === settings.FontName);
    const stack = opt
      ? opt.stack
      : settings.FontName
        ? `"${settings.FontName}", ${settings.BodySerif ? 'var(--serif)' : 'var(--sans)'}`
        : settings.BodySerif
          ? 'var(--serif)'
          : 'var(--sans)';
    document.documentElement.style.setProperty('--bodyfont', stack);
  }, [settings.FontName, settings.BodySerif]);

  // Hydrate persisted local PC data (IndexedDB: Bible/Lexicon files, Sermons, Marks, DirHandle)
  useEffect(() => {
    let active = true;
    Promise.all([
      loadPersistedDataStore(),
      loadPersistedSermons(),
      loadPersistedMarks(),
      idbGetDirHandle(),
    ])
      .then(([persistedStore, persistedSermons, persistedMarks, dirHandle]) => {
        if (!active) return;
        if (persistedStore.files.length > 0) {
          setStore(persistedStore);
        }
        if (persistedSermons.length > 0) {
          setSermons(persistedSermons);
        }
        if (Object.keys(persistedMarks).length > 0) {
          setMarks(persistedMarks);
        }
        if (dirHandle) {
          setSermonDirHandle(dirHandle);
        }
      })
      .finally(() => {
        if (active) setDbHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Support #ieum=GEN.1.3 deep linking
  useEffect(() => {
    const m = window.location.hash.match(/ieum=([A-Z0-9]+)\.(\d+)\.(\d+)/i);
    if (!m) return;
    const code = m[1].toUpperCase();
    for (const [fullName, id] of Object.entries(BOOK_ID_BY_FULL)) {
      if (id === code) {
        const bi = Bibleinfo.getBookNumberByFull(fullName);
        if (bi >= 0) {
          const ci = Math.max(0, parseInt(m[2], 10) - 1);
          const vi = Math.max(0, parseInt(m[3], 10) - 1);
          setPos({ b: bi, c: ci, v: vi });
          setSheetOpen(true);
        }
        break;
      }
    }
  }, []);

  const goto = useCallback(
    (b: number, c: number, v: number) => {
      const safeB = Math.max(0, Math.min(65, b));
      const safeC = Math.max(0, Math.min(Bibleinfo.getChapterNumber(safeB) - 1, c));
      const safeV = Math.max(0, Math.min(Bibleinfo.getVerseNumber(safeB, safeC) - 1, v));
      setPos({ b: safeB, c: safeC, v: safeV });
      updateSettings({ Book: safeB, Chapter: safeC, Verse: safeV });
    },
    [updateSettings]
  );

  const nextVerse = useCallback(() => {
    const maxV = Bibleinfo.getVerseNumber(pos.b, pos.c) - 1;
    if (pos.v < maxV) {
      goto(pos.b, pos.c, pos.v + 1);
    } else if (pos.c < Bibleinfo.getChapterNumber(pos.b) - 1) {
      goto(pos.b, pos.c + 1, 0);
    } else if (pos.b < 65) {
      goto(pos.b + 1, 0, 0);
    }
  }, [pos, goto]);

  const priorVerse = useCallback(() => {
    if (pos.v > 0) {
      goto(pos.b, pos.c, pos.v - 1);
    } else if (pos.c > 0) {
      const prevC = pos.c - 1;
      goto(pos.b, prevC, Bibleinfo.getVerseNumber(pos.b, prevC) - 1);
    } else if (pos.b > 0) {
      const prevB = pos.b - 1;
      const prevC = Bibleinfo.getChapterNumber(prevB) - 1;
      goto(prevB, prevC, Bibleinfo.getVerseNumber(prevB, prevC) - 1);
    }
  }, [pos, goto]);

  const nextChapter = useCallback(() => {
    if (pos.c < Bibleinfo.getChapterNumber(pos.b) - 1) {
      goto(pos.b, pos.c + 1, 0);
    } else if (pos.b < 65) {
      goto(pos.b + 1, 0, 0);
    }
  }, [pos, goto]);

  const priorChapter = useCallback(() => {
    if (pos.c > 0) {
      goto(pos.b, pos.c - 1, 0);
    } else if (pos.b > 0) {
      const prevB = pos.b - 1;
      goto(prevB, Bibleinfo.getChapterNumber(prevB) - 1, 0);
    }
  }, [pos, goto]);

  const handleSelectCode = useCallback(
    (code: string) => {
      const normalized = code.trim().toUpperCase();
      if (!/^[HG]\d+$/.test(normalized)) {
        notify('원어코드는 H 또는 G로 시작해야 합니다 (예: H1254)', 'warn');
        return;
      }
      setScode(normalized);
      setSettings((prev) => {
        const visibleCols: ColumnLetter[] = ['A'];
        if (prev.ColumnBShow) visibleCols.push('B');
        if (prev.ColumnCShow) visibleCols.push('C');
        if (prev.ColumnDShow) visibleCols.push('D');

        const hasVisibleLexicon = visibleCols.some((col) => {
          const k1 = prev[`ColumnKind${col}1` as keyof AppSettings];
          const k2 = prev[`ColumnKind${col}2` as keyof AppSettings];
          const twoRows = Boolean(prev[`ColumnRows2${col}` as keyof AppSettings]);
          return k1 === '원어사전' || (twoRows && k2 === '원어사전');
        });

        const next: AppSettings = hasVisibleLexicon
          ? { ...prev, SCode: normalized }
          : { ...prev, SCode: normalized, ColumnDShow: true, ColumnKindD1: '원어사전' };
        safeStore.setItem('bethset', JSON.stringify(next));
        return next;
      });
    },
    [notify]
  );

  // Highlighting / Underlining selected range inside a verse
  const getSelectionVerseInfo = () => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    const anchorEl =
      range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
        ? (range.commonAncestorContainer as HTMLElement)
        : range.commonAncestorContainer.parentElement;
    const vrow = anchorEl?.closest<HTMLElement>('.vrow[data-verse-key]');
    const bodyEl = vrow?.querySelector<HTMLElement>('[data-verse-body="1"]');
    if (!vrow || !bodyEl) return null;
    const verseKey = vrow.dataset.verseKey!;
    const s = getTextOffsetWithin(bodyEl, range.startContainer, range.startOffset);
    const e = getTextOffsetWithin(bodyEl, range.endContainer, range.endOffset);
    if (e <= s) return null;
    return { verseKey, s, e, sel };
  };

  const handleApplyMark = (type: 'hl' | 'ul', color: string) => {
    const info = getSelectionVerseInfo();
    if (!info) {
      notify('본문에서 형광펜/밑줄을 적용할 텍스트를 먼저 드래그하세요.', 'warn');
      return;
    }
    const { verseKey, s, e, sel } = info;
    setMarks((prev) => {
      const list = [...(prev[verseKey] || []), { t: type, c: color, s, e }];
      const next = { ...prev, [verseKey]: list };
      void savePersistedMarks(next);
      return next;
    });
    sel.removeAllRanges();
    notify(type === 'hl' ? '형광펜을 표시했습니다.' : '밑줄을 표시했습니다.');
  };

  const handleClearMarks = () => {
    const info = getSelectionVerseInfo();
    if (!info) {
      notify('지울 텍스트 범위를 드래그하세요.', 'warn');
      return;
    }
    const { verseKey, s, e, sel } = info;
    setMarks((prev) => {
      const existing = prev[verseKey] || [];
      const remaining = existing.filter((m) => m.e <= s || m.s >= e);
      const next = { ...prev };
      if (remaining.length) next[verseKey] = remaining;
      else delete next[verseKey];
      void savePersistedMarks(next);
      return next;
    });
    sel.removeAllRanges();
    notify('선택 영역의 표시를 지웠습니다.');
  };

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target ? /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) : false;

      if (e.key === 'Escape') {
        if (dialog) {
          dialog.onCancel?.();
          setDialog(null);
          return;
        }
        if (sermonSearchOpen) {
          setSermonSearchOpen(false);
          return;
        }
        if (bcvReq) {
          setBcvReq(null);
          return;
        }
        if (sheetOpen) {
          setSheetOpen(false);
          return;
        }
        if (drawerTool) {
          setDrawerTool('');
          return;
        }
        return;
      }

      if (e.key === 'F1') {
        e.preventDefault();
        setDrawerTool((prev) => (prev === 'help' ? '' : 'help'));
        return;
      }
      if (e.key === 'F6') {
        e.preventDefault();
        setSearchModeInitial('word');
        setDrawerTool('search');
        return;
      }
      if (e.key === 'F7') {
        e.preventDefault();
        setSearchModeInitial('code');
        setDrawerTool('search');
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        setDrawerTool('extract');
        return;
      }
      if (e.key === 'F11') {
        e.preventDefault();
        setDrawerTool((prev) => (prev === 'settings' ? '' : 'settings'));
        return;
      }

      if (e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'n') {
          e.preventDefault();
          nextVerse();
          return;
        }
        if (k === 'b') {
          e.preventDefault();
          priorVerse();
          return;
        }
        if (k === 'u') {
          e.preventDefault();
          nextChapter();
          return;
        }
        if (k === 'y') {
          e.preventDefault();
          priorChapter();
          return;
        }
        if (k === 'k') {
          e.preventDefault();
          setBcvReq({ initial: pos, rect: null, onSelect: (p) => goto(p.b, p.c, p.v) });
          return;
        }
        if (k === 'd') {
          e.preventDefault();
          directInputRef.current?.focus();
          return;
        }
        if (e.key === '2' || e.key === '3' || e.key === '4') {
          e.preventDefault();
          const col = (['B', 'C', 'D'] as ColumnLetter[])[Number(e.key) - 2];
          const key = `Column${col}Show` as keyof AppSettings;
          const nextVal = !settings[key];
          updateSettings({ [key]: nextVal });
          notify(`${Number(e.key)}열 표시 ${nextVal ? '켬' : '끔'}`);
          return;
        }
      }

      if (e.ctrlKey && !typing) {
        const k = e.key.toLowerCase();
        if (k === 'g') {
          e.preventDefault();
          setSearchModeInitial('code');
          setDrawerTool('search');
          return;
        }
      }

      if (typing || mode !== 'bible') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        nextVerse();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        priorVerse();
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        nextChapter();
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        priorChapter();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    dialog,
    sermonSearchOpen,
    bcvReq,
    sheetOpen,
    drawerTool,
    mode,
    pos,
    settings,
    goto,
    nextVerse,
    priorVerse,
    nextChapter,
    priorChapter,
    updateSettings,
    notify,
  ]);

  const activePack = useMemo(
    () => getPackFor(EMPTY_CUSTOM_PACKS, pos.b, pos.c, activeUnifiedPack),
    [pos.b, pos.c, activeUnifiedPack]
  );
  const currentHasPackData = Boolean(activePack?.units?.[String(pos.v + 1)]);

  const handleSaveSermons = (next: SermonItem[]) => {
    setSermons(next);
    void savePersistedSermons(next);
  };

  const handleOpenSermonInOffice = (it: SermonItem) => {
    const content = it.doc?.trim() ? it.doc : buildSermonDocText(it, store);
    setOfficePanes((prev) => {
      const already = prev.find((p) => p.linkedSermonId === it.id);
      if (already) return prev;
      const empty = prev.find((p) => !p.content.trim() && !p.pdfDoc);
      if (empty) {
        return prev.map((p) =>
          p.id === empty.id
            ? { ...p, title: it.title || p.title, content, linkedSermonId: it.id, dirty: false }
            : p
        );
      }
      if (prev.length < 5) {
        return [
          ...prev,
          {
            id: `pane_${Date.now()}`,
            title: it.title || '설교문',
            content,
            linkedSermonId: it.id,
            dirty: false,
            previewMd: false,
          },
        ];
      }
      const next = [...prev];
      next[next.length - 1] = {
        ...next[next.length - 1],
        title: it.title || '설교문',
        content,
        linkedSermonId: it.id,
        dirty: false,
      };
      return next;
    });
    setMode('office');
    notify(`"${it.title}" 설교문을 작업실로 열었습니다.`);
  };

  const handlePickSermonDir = async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const picker = (window as any).showDirectoryPicker;
    if (!picker) return null;
    try {
      const handle: FileSystemDirectoryHandle = await picker({
        id: 'eumsermon',
        mode: 'readwrite',
      });
      setSermonDirHandle(handle);
      idbPutDirHandle(handle);
      notify(`설교 폴더를 연결했습니다: ${handle.name}`);
      return handle;
    } catch {
      return null;
    }
  };

  const handleSaveToSermonFolder = async (
    filename: string,
    bytes: Uint8Array,
    subfolder: string
  ) => {
    let dir = sermonDirHandle;
    if (dir) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let perm = await (dir as any).queryPermission({ mode: 'readwrite' });
        if (perm !== 'granted') {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          perm = await (dir as any).requestPermission({ mode: 'readwrite' });
        }
        if (perm !== 'granted') dir = null;
      } catch {
        dir = null;
      }
    }
    if (!dir) dir = await handlePickSermonDir();
    if (!dir) {
      downloadBlob(
        new Blob([bytes.buffer as ArrayBuffer], { type: 'application/hwp+zip' }),
        filename
      );
      notify('폴더를 선택하지 않아 파일 다운로드로 저장했습니다.', 'warn');
      return;
    }

    try {
      let target = dir;
      if (subfolder.trim()) {
        for (const seg of subfolder.split(/[/\\]+/)) {
          const clean = seg.trim();
          if (clean) target = await target.getDirectoryHandle(clean, { create: true });
        }
      }
      const fh = await target.getFileHandle(filename, { create: true });
      const writable = await fh.createWritable();
      await writable.write(bytes.buffer as ArrayBuffer);
      await writable.close();
      notify(`이음설교 폴더에 저장했습니다: ${subfolder ? `${subfolder}/` : ''}${filename}`);
    } catch (err) {
      downloadBlob(
        new Blob([bytes.buffer as ArrayBuffer], { type: 'application/hwp+zip' }),
        filename
      );
      notify(
        `폴더 저장 실패(${err instanceof Error ? err.message : '오류'}) — 다운로드로 저장했습니다.`,
        'warn'
      );
    }
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--night)] text-[var(--ink)]">
      <IeumSprite />
      <TopBar
        mode={mode}
        pos={pos}
        showBottomSheet={settings.ShowBottomKnowledgeSheet}
        onSetMode={(m) => {
          setMode(m);
          if (m !== 'bible' && (drawerTool === 'search' || drawerTool === 'extract' || drawerTool === 'data')) {
            setDrawerTool('');
          }
        }}
        onOpenBcvPopover={(rect) =>
          setBcvReq({
            initial: pos,
            rect,
            onSelect: (p) => goto(p.b, p.c, p.v),
          })
        }
        onPriorChapter={priorChapter}
        onPriorVerse={priorVerse}
        onNextVerse={nextVerse}
        onNextChapter={nextChapter}
        onDirectInput={(raw) => {
          const parsed = parseBCV(raw, pos.b, pos.c, pos.v);
          if (!parsed) return;
          if ('error' in parsed) {
            notify(parsed.error, 'warn');
            return;
          }
          goto(parsed.book, parsed.chapter, parsed.verse);
        }}
        onApplyMark={handleApplyMark}
        onClearMarks={handleClearMarks}
        onToggleBottomSheet={(checked) => {
          updateSettings({ ShowBottomKnowledgeSheet: checked });
          setSheetOpen(checked);
        }}
        directInputRef={directInputRef}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Rail
          mode={mode}
          activeTool={drawerTool}
          sermonSub={sermonSub}
          onSelectTool={(t) => {
            if (t === 'search') setSearchModeInitial('word');
            setDrawerTool(t);
          }}
          onSelectSermonSub={setSermonSub}
          onOpenSermonSearch={() => setSermonSearchOpen(true)}
        />

        <div className="flex min-w-0 flex-1 overflow-hidden">
          <ErrorBoundary>
            {mode === 'bible' && (
              <BibleStage
                store={store}
                settings={settings}
                pos={pos}
                scode={scode}
                marks={marks}
                packs={EMPTY_CUSTOM_PACKS}
                unifiedBooks={loadedUnifiedBooks}
                sharedRegistry={sharedRegistry}
                onEnsureBookPack={ensureBookPack}
                onUpdateSettings={updateSettings}
                onSelectVerse={(b, c, v, openSheetIfData) => {
                  goto(b, c, v);
                  if (settings.ShowBottomKnowledgeSheet && openSheetIfData) {
                    setSheetOpen(true);
                  }
                }}
                onSelectCode={handleSelectCode}
                onJumpRef={(b, c, v) => {
                  goto(b, c, v);
                  notify(`${Bibleinfo.getShortBookName(b)} ${c + 1}:${v + 1} 구절로 이동했습니다.`);
                }}
                onOpenBcvPopover={(paneId, rect, current) =>
                  setBcvReq({
                    initial: current,
                    rect,
                    onSelect: (next) =>
                      setPanePositions((prev) => ({
                        ...prev,
                        [paneId]: next,
                      })),
                  })
                }
                panePositions={panePositions}
                onUpdatePanePos={(paneId, next) =>
                  setPanePositions((prev) => ({ ...prev, [paneId]: next }))
                }
                onOpenTool={(t) => setDrawerTool(t)}
              />
            )}

            {mode === 'apocrypha' && (
              <Suspense fallback={<StageFallback />}>
                <ApocryphaStage settings={settings} onNotify={notify} />
              </Suspense>
            )}

            {mode === 'sermon' && (
              <Suspense fallback={<StageFallback />}>
                <SermonStage
                  sermons={sermons}
                  subView={sermonSub}
                  onSaveSermons={handleSaveSermons}
                  onOpenInOffice={handleOpenSermonInOffice}
                  onOpenBibleRef={(b, c, v) => {
                    goto(b, c, v);
                    setMode('bible');
                  }}
                  onDialog={setDialog}
                  onNotify={notify}
                />
              </Suspense>
            )}

            {mode === 'office' && (
              <Suspense fallback={<StageFallback />}>
                <OfficeStage
                  panes={officePanes}
                  onChangePanes={setOfficePanes}
                  onSaveToSermonDoc={(sermonId, content) => {
                    setSermons((prev) => {
                      const next = prev.map((it) =>
                        it.id === sermonId
                          ? { ...it, doc: content, updatedAt: new Date().toISOString() }
                          : it
                      );
                      void savePersistedSermons(next);
                      return next;
                    });
                  }}
                  onSaveToSermonFolder={handleSaveToSermonFolder}
                  onDialog={setDialog}
                  onNotify={notify}
                />
              </Suspense>
            )}

            {mode === 'timeline' && (
              <Suspense fallback={<StageFallback />}>
                <TimelineStage
                  onJumpToVerse={(b, c, v) => {
                    goto(b, c, v);
                    setMode('bible');
                  }}
                />
              </Suspense>
            )}
          </ErrorBoundary>

          {drawerTool && (
            <Suspense fallback={null}>
              <Drawers
                tool={drawerTool}
                store={store}
                settings={settings}
                pos={pos}
                searchModeInitial={searchModeInitial}
                onClose={() => setDrawerTool('')}
                onNavigate={(b, c, v) => {
                  goto(b, c, v);
                  setMode('bible');
                }}
                onSelectCode={handleSelectCode}
                onUpdateSettings={updateSettings}
                onResetSettings={() => {
                  setSettings(DEFAULT_SETTINGS);
                  safeStore.setItem('bethset', JSON.stringify(DEFAULT_SETTINGS));
                  notify('설정을 기본값으로 되돌렸습니다.');
                }}
                onImportFiles={(results) => {
                  const firstNav = results.find((r) => r.bibleEntry && r.firstPos)?.firstPos ?? null;
                  const now = new Date().toISOString();
                  const bibleRecs: PersistedBibleRecord[] = [];
                  const lexRecs: PersistedLexiconRecord[] = [];

                  for (const res of results) {
                    if (res.bibleEntry) {
                      bibleRecs.push({
                        name: res.name,
                        kind: res.kind,
                        table: res.table,
                        rows: res.rows,
                        entry: res.bibleEntry,
                        updatedAt: now,
                      });
                    } else if (res.lexiconMap) {
                      lexRecs.push({
                        name: res.name,
                        kind: res.kind,
                        table: res.table,
                        rows: res.rows,
                        map: res.lexiconMap,
                        updatedAt: now,
                      });
                    }
                  }

                  safeStore.removeItem('ieum.store.cleared');
                  void savePersistedFiles(bibleRecs, lexRecs).catch(() => {
                    notify('본체 브라우저 저장소 저장에 실패했습니다 (용량 확인 필요).', 'warn');
                  });

                  setStore((prev) => {
                    const hadOnlyDemo =
                      prev.files.length > 0 && prev.files.every((f) => f.source === 'demo');
                    const nextBible = hadOnlyDemo ? {} : { ...prev.bible };
                    const nextLexicon = hadOnlyDemo ? {} : { ...prev.lexicon };
                    const nextFiles = hadOnlyDemo ? [] : [...prev.files];

                    for (const res of results) {
                      if (res.bibleEntry) {
                        nextBible[res.name] = res.bibleEntry;
                      } else if (res.lexiconMap) {
                        nextLexicon[res.name] = res.lexiconMap;
                      }
                      const filtered = nextFiles.filter(
                        (f) => !(f.name === res.name && f.table === res.table)
                      );
                      nextFiles.splice(0, nextFiles.length, ...filtered, {
                        name: res.name,
                        kind: res.kind,
                        table: res.table,
                        rows: res.rows,
                        source: 'local',
                      });
                    }
                    return { bible: nextBible, lexicon: nextLexicon, files: nextFiles };
                  });
                  notify(`${results.length}개의 데이터 파일을 이 PC에 영구 등록했습니다.`);
                  if (firstNav) goto(firstNav.b, firstNav.c, firstNav.v);
                }}
                onDeleteRegisteredFile={(name, table) => {
                  void deletePersistedFile(name, table);
                  setStore((prev) => {
                    const nextBible = { ...prev.bible };
                    const nextLex = { ...prev.lexicon };
                    if (table === 'lexicon') delete nextLex[name];
                    else delete nextBible[name];
                    return {
                      bible: nextBible,
                      lexicon: nextLex,
                      files: prev.files.filter((f) => !(f.name === name && f.table === table)),
                    };
                  });
                  notify(`${name} 항목을 제거했습니다.`);
                }}
                onRestoreDemoStore={() => {
                  safeStore.removeItem('ieum.store.cleared');
                  setStore(createDemoStore());
                  notify('샘플 성경 · 원어 데이터를 복원했습니다.');
                }}
                onClearStore={() => {
                  safeStore.setItem('ieum.store.cleared', '1');
                  void clearPersistedDataStore();
                  setStore({ bible: {}, lexicon: {}, files: [] });
                  notify('본체에 저장된 모든 데이터를 비웠습니다.');
                }}
                onOpenBcvPopover={(initial, rect, callback) =>
                  setBcvReq({ initial, rect, onSelect: callback })
                }
                onNotify={notify}
                onDialog={setDialog}
              />
            </Suspense>
          )}
        </div>
      </div>

      {/* Bottom Footer Status Bar */}
      <footer className="flex h-7 shrink-0 items-center justify-between border-t border-[var(--line)] bg-[var(--paper)] px-3 text-[11px] text-[var(--ink-soft)] tabular-nums">
        <div className="flex items-center gap-3 truncate">
          <span className="font-semibold text-[var(--navy)]">
            {Bibleinfo.getFullBookName(pos.b)} {pos.c + 1}:{pos.v + 1}
          </span>
          <span>원어코드: {scode}</span>
          <span>
            등록 자료: {store.files.length}개
            {!dbHydrated ? ' (불러오는 중...)' : ''}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {settings.ShowBottomKnowledgeSheet && currentHasPackData && (
            <button
              type="button"
              onClick={() => setSheetOpen((prev) => !prev)}
              className="font-bold text-[var(--gold)] hover:underline"
            >
              하단 배경창 {sheetOpen ? '닫기' : '열기'}
            </button>
          )}
          <span className="hidden sm:inline">단축키 F1 · 검색 F6/F7 · 추출 F8</span>
        </div>
      </footer>

      <KnowledgeSheet
        open={sheetOpen}
        bookIndex={pos.b}
        chapIndex={pos.c}
        verseOneBased={pos.v + 1}
        packs={EMPTY_CUSTOM_PACKS}
        unifiedPack={activeUnifiedPack}
        sharedRegistry={sharedRegistry}
        onClose={() => setSheetOpen(false)}
      />

      <BcvPopover
        open={Boolean(bcvReq)}
        initialPos={bcvReq?.initial || pos}
        anchorRect={bcvReq?.rect || null}
        onSelect={(next) => bcvReq?.onSelect(next)}
        onClose={() => setBcvReq(null)}
      />

      <ModalDialog dialog={dialog} onClose={() => setDialog(null)} />

      {sermonSearchOpen && (
        <Suspense fallback={null}>
          <SermonSearchModal
            open={sermonSearchOpen}
            sermons={sermons}
            sermonDirHandle={sermonDirHandle}
            onClose={() => setSermonSearchOpen(false)}
            onPickSermonDir={handlePickSermonDir}
            onOpenInOffice={handleOpenSermonInOffice}
            onNotify={notify}
          />
        </Suspense>
      )}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-10 right-4 z-50 rounded-lg border px-3.5 py-2 text-xs font-semibold shadow-lg ${
            toast.kind === 'warn'
              ? 'border-[var(--danger)]/40 bg-[var(--danger-soft)] text-[var(--danger)]'
              : 'border-[var(--navy)] bg-[var(--navy)] text-white'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
