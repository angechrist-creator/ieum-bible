import { useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  Download,
  Eye,
  FilePlus2,
  FolderOutput,
  GripVertical,
  PanelRightClose,
  Plus,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { AppDialog } from '../types/bible';
import {
  downloadBlob,
  loadPdfJs,
  readDocxFile,
  readHwpxFile,
  readTextFile,
} from '../utils/docParsers';
import { convertHwpInWorker } from '../utils/hwpWorker';
import { markdownToSafeHtml } from '../utils/textRender';
import { buildHwpxArchive } from '../utils/zip';

export interface OfficePaneDoc {
  id: string;
  title: string;
  content: string;
  dirty: boolean;
  previewMd: boolean;
  linkedSermonId?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pdfDoc?: any;
  pdfPage?: number;
  pdfPages?: number;
  pdfZoom?: number;
}

function createEmptyPane(idx: number): OfficePaneDoc {
  return {
    id: `pane_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: `문서 ${idx}`,
    content: '',
    dirty: false,
    previewMd: false,
  };
}

interface PdfCanvasProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pdfDoc: any;
  pageNum: number;
  zoom: number;
}

function PdfCanvas({ pdfDoc, pageNum, zoom }: PdfCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNum);
        if (cancelled) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: zoom });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        await page.render({ canvasContext: ctx, viewport }).promise;
      } catch {
        // ignore render error on unmount
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNum, zoom]);

  return <canvas ref={canvasRef} className="mx-auto block rounded shadow-md bg-white" />;
}

interface OfficeStageProps {
  panes: OfficePaneDoc[];
  onChangePanes: React.Dispatch<React.SetStateAction<OfficePaneDoc[]>>;
  onSaveToSermonDoc: (sermonId: string, content: string) => void;
  onSaveToSermonFolder: (filename: string, bytes: Uint8Array, subfolder: string) => Promise<void>;
  onDialog: (d: AppDialog) => void;
  onNotify: (msg: string, kind?: 'info' | 'warn') => void;
}

export function OfficeStage({
  panes,
  onChangePanes,
  onSaveToSermonDoc,
  onSaveToSermonFolder,
  onDialog,
  onNotify,
}: OfficeStageProps) {
  const [subfolder, setSubfolder] = useState('');
  const [loadingMap, setLoadingMap] = useState<Record<string, string>>({});
  const dragIdxRef = useRef<number | null>(null);
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});
  const saveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pendingSaveRef = useRef<Record<string, string>>({});
  const onSaveRef = useRef(onSaveToSermonDoc);
  onSaveRef.current = onSaveToSermonDoc;

  useEffect(() => {
    return () => {
      for (const [sid, timer] of Object.entries(saveTimersRef.current)) {
        clearTimeout(timer);
        if (pendingSaveRef.current[sid] !== undefined) {
          onSaveRef.current(sid, pendingSaveRef.current[sid]);
        }
      }
    };
  }, []);

  const scheduleSermonSave = (sermonId: string, content: string) => {
    pendingSaveRef.current[sermonId] = content;
    if (saveTimersRef.current[sermonId]) {
      clearTimeout(saveTimersRef.current[sermonId]);
    }
    saveTimersRef.current[sermonId] = setTimeout(() => {
      const latest = pendingSaveRef.current[sermonId];
      delete saveTimersRef.current[sermonId];
      delete pendingSaveRef.current[sermonId];
      if (latest !== undefined) onSaveRef.current(sermonId, latest);
    }, 500);
  };

  useEffect(() => {
    if (panes.length === 0) {
      onChangePanes([createEmptyPane(1)]);
    }
  }, [panes.length, onChangePanes]);

  const updatePane = (id: string, patch: Partial<OfficePaneDoc>) => {
    onChangePanes((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const openFileInPane = async (paneId: string, file: File) => {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const setBusy = (msg: string) =>
      setLoadingMap((prev) => (msg ? { ...prev, [paneId]: msg } : (({ [paneId]: _x, ...rest }) => rest)(prev)));

    try {
      if (ext === 'pdf') {
        setBusy('PDF 문서를 여는 중...');
        const pdfjs = await loadPdfJs();
        const bytes = new Uint8Array(await file.arrayBuffer());
        const doc = await pdfjs.getDocument({ data: bytes }).promise;
        updatePane(paneId, {
          title: file.name,
          pdfDoc: doc,
          pdfPage: 1,
          pdfPages: doc.numPages,
          pdfZoom: 1.15,
          dirty: false,
        });
        onNotify(`${file.name} (${doc.numPages}쪽)을 열었습니다.`);
      } else if (ext === 'docx') {
        setBusy('DOCX 문서를 읽는 중...');
        const txt = await readDocxFile(file);
        updatePane(paneId, {
          title: file.name,
          content: txt,
          pdfDoc: undefined,
          dirty: false,
        });
      } else if (ext === 'hwpx') {
        setBusy('HWPX 문서를 읽는 중...');
        const txt = await readHwpxFile(file);
        updatePane(paneId, {
          title: file.name,
          content: txt,
          pdfDoc: undefined,
          dirty: false,
        });
      } else if (ext === 'hwp') {
        setBusy('HWP 5.x 문서 변환 준비 중...');
        const txt = await convertHwpInWorker(file, setBusy);
        updatePane(paneId, {
          title: file.name,
          content: txt,
          pdfDoc: undefined,
          dirty: false,
        });
      } else if (['txt', 'md', 'markdown', 'csv', 'log'].includes(ext)) {
        const txt = await readTextFile(file);
        updatePane(paneId, {
          title: file.name,
          content: txt,
          pdfDoc: undefined,
          dirty: false,
          previewMd: ext === 'md' || ext === 'markdown',
        });
      } else {
        onNotify(`지원하지 않는 문서 형식입니다 (.${ext})`, 'warn');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '문서 열기 실패', 'warn');
    } finally {
      setBusy('');
    }
  };

  const tryOpenFileWithDirtyCheck = (pane: OfficePaneDoc, file: File) => {
    if (pane.dirty) {
      onDialog({
        kind: 'confirm',
        title: '변경 사항 확인',
        message: `"${pane.title}" 문서에 저장되지 않은 편집 내용이 있습니다. 새 파일로 덮어쓸까요?`,
        onConfirm: () => void openFileInPane(pane.id, file),
      });
    } else {
      void openFileInPane(pane.id, file);
    }
  };

  const closePane = (pane: OfficePaneDoc) => {
    if (panes.length <= 1) return;
    const exec = () => onChangePanes((prev) => prev.filter((x) => x.id !== pane.id));
    if (pane.dirty) {
      onDialog({
        kind: 'confirm',
        title: '편집 창 닫기',
        message: `"${pane.title}"에 저장되지 않은 내용이 있습니다. 닫으시겠습니까?`,
        onConfirm: exec,
      });
    } else {
      exec();
    }
  };

  const exportHwpx = (pane: OfficePaneDoc, toFolder: boolean) => {
    const cleanName = (pane.title || '설교문').replace(/\.[^.]+$/, '');
    const bytes = buildHwpxArchive(pane.content, cleanName);
    if (toFolder) {
      void onSaveToSermonFolder(`${cleanName}.hwpx`, bytes, subfolder);
    } else {
      downloadBlob(
        new Blob([bytes.buffer as ArrayBuffer], { type: 'application/hwp+zip' }),
        `${cleanName}.hwpx`
      );
      onNotify(`${cleanName}.hwpx 파일로 내보냈습니다.`);
    }
    if (pane.linkedSermonId) {
      onSaveToSermonDoc(pane.linkedSermonId, pane.content);
    }
    updatePane(pane.id, { dirty: false });
  };

  const exportMarkdown = (pane: OfficePaneDoc) => {
    const cleanName = (pane.title || '문서').replace(/\.[^.]+$/, '');
    downloadBlob(
      new Blob([pane.content], { type: 'text/markdown;charset=utf-8' }),
      `${cleanName}.md`
    );
    if (pane.linkedSermonId) {
      onSaveToSermonDoc(pane.linkedSermonId, pane.content);
    }
    updatePane(pane.id, { dirty: false });
    onNotify(`${cleanName}.md 파일로 내보냈습니다.`);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--night)]">
      {/* Office Top Control Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--paper)] px-4 py-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-[var(--navy)]">문서 작업실 ({panes.length}/5창)</span>
          <button
            type="button"
            disabled={panes.length >= 5}
            onClick={() => onChangePanes((prev) => [...prev, createEmptyPane(prev.length + 1)])}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 font-semibold text-[var(--navy)] hover:bg-[var(--gold-soft)] disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" /> 창 추가
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-[11.5px] text-[var(--ink-soft)]">
            <span>이음설교 하위 폴더:</span>
            <input
              type="text"
              value={subfolder}
              onChange={(e) => setSubfolder(e.target.value)}
              placeholder="예: 2026/주일"
              className="w-28 rounded border border-[var(--line)] bg-[var(--card)] px-2 py-0.5 text-xs text-[var(--ink)]"
            />
          </label>
          <span className="hidden md:inline text-[11px] text-[var(--ink-soft)]">
            HWP · HWPX · DOCX · MD · TXT · PDF 지원
          </span>
        </div>
      </div>

      {/* Multi-pane Workspace */}
      <div
        style={{
          gridTemplateColumns: `repeat(${Math.max(1, panes.length)}, minmax(0, 1fr))`,
        }}
        className="grid min-h-0 flex-1 gap-2 overflow-hidden p-2"
      >
        {panes.map((pane, idx) => {
          const busyMsg = loadingMap[pane.id];
          return (
            <section
              key={pane.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) tryOpenFileWithDirtyCheck(pane, file);
              }}
              className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--card)] shadow-xs"
            >
              {/* Pane Header (Draggable for reordering) */}
              <header
                draggable
                onDragStart={() => {
                  dragIdxRef.current = idx;
                }}
                onDragEnd={() => {
                  dragIdxRef.current = null;
                }}
                onDragOver={(e) => {
                  if (dragIdxRef.current !== null) e.preventDefault();
                }}
                onDrop={(e) => {
                  const from = dragIdxRef.current;
                  if (from === null || from === idx) return;
                  e.stopPropagation();
                  onChangePanes((prev) => {
                    const next = [...prev];
                    const [moved] = next.splice(from, 1);
                    next.splice(idx, 0, moved);
                    return next;
                  });
                  dragIdxRef.current = null;
                }}
                className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[var(--line-soft)] bg-[var(--paper)] px-2.5 py-1.5"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-[var(--stone)]" />
                  <input
                    type="text"
                    value={pane.title}
                    onChange={(e) => updatePane(pane.id, { title: e.target.value, dirty: true })}
                    className="w-32 truncate rounded border border-transparent bg-transparent px-1 py-0.5 text-xs font-bold text-[var(--navy)] hover:border-[var(--line)] focus:border-[var(--gold)] focus:bg-white"
                  />
                  {pane.dirty && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--gold)]" title="수정됨" />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <input
                    ref={(el) => {
                      fileInputsRef.current[pane.id] = el;
                    }}
                    type="file"
                    accept=".txt,.md,.markdown,.docx,.hwpx,.hwp,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) tryOpenFileWithDirtyCheck(pane, f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputsRef.current[pane.id]?.click()}
                    title="문서 열기"
                    className="inline-flex items-center gap-0.5 rounded border border-[var(--line)] bg-[var(--card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--navy)] hover:bg-[var(--night-2)]"
                  >
                    <FilePlus2 className="h-3 w-3" /> 열기
                  </button>

                  {!pane.pdfDoc && (
                    <>
                      <button
                        type="button"
                        onClick={() => updatePane(pane.id, { previewMd: !pane.previewMd })}
                        title="마크다운 미리보기 전환"
                        className={`inline-flex items-center gap-0.5 rounded border px-2 py-0.5 text-[11px] font-semibold ${
                          pane.previewMd
                            ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                            : 'border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)]'
                        }`}
                      >
                        <Eye className="h-3 w-3" /> MD
                      </button>
                      <button
                        type="button"
                        onClick={() => exportMarkdown(pane)}
                        title=".md 내려받기"
                        className="inline-flex items-center gap-0.5 rounded border border-[var(--line)] bg-[var(--card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink)] hover:bg-[var(--night-2)]"
                      >
                        <Download className="h-3 w-3" /> .md
                      </button>
                      <button
                        type="button"
                        onClick={() => exportHwpx(pane, false)}
                        title=".hwpx 내려받기"
                        className="inline-flex items-center gap-0.5 rounded border border-[var(--line)] bg-[var(--card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink)] hover:bg-[var(--night-2)]"
                      >
                        <Download className="h-3 w-3" /> .hwpx
                      </button>
                      <button
                        type="button"
                        onClick={() => exportHwpx(pane, true)}
                        title="이음설교 폴더에 .hwpx 저장"
                        className="inline-flex items-center gap-0.5 rounded border border-[var(--gold)] bg-[var(--gold-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--navy)] hover:bg-[var(--gold)] hover:text-white"
                      >
                        <FolderOutput className="h-3 w-3" /> 폴더저장
                      </button>
                      {pane.linkedSermonId && (
                        <button
                          type="button"
                          onClick={() => {
                            onSaveToSermonDoc(pane.linkedSermonId!, pane.content);
                            updatePane(pane.id, { dirty: false });
                            onNotify('연결된 설교 기록에 원고를 저장했습니다.');
                          }}
                          className="inline-flex items-center gap-0.5 rounded bg-[var(--navy)] px-2 py-0.5 text-[11px] font-bold text-white hover:bg-[var(--navy-soft)]"
                        >
                          <BookMarked className="h-3 w-3" /> 설교문 저장
                        </button>
                      )}
                    </>
                  )}

                  {panes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => closePane(pane)}
                      title="창 닫기"
                      className="rounded p-1 text-[var(--ink-soft)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    >
                      <PanelRightClose className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </header>

              {/* Pane Content */}
              {busyMsg ? (
                <div className="flex flex-1 items-center justify-center p-6 text-xs font-semibold text-[var(--gold)]">
                  {busyMsg}
                </div>
              ) : pane.pdfDoc ? (
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#ECE7D9]">
                  <div className="flex shrink-0 items-center justify-between border-b border-[var(--line)] bg-[var(--paper)] px-3 py-1.5 text-xs">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={(pane.pdfPage || 1) <= 1}
                        onClick={() =>
                          updatePane(pane.id, { pdfPage: Math.max(1, (pane.pdfPage || 1) - 1) })
                        }
                        className="rounded border border-[var(--line)] bg-[var(--card)] px-2 py-0.5 disabled:opacity-40"
                      >
                        이전 쪽
                      </button>
                      <span className="font-semibold tabular-nums">
                        {pane.pdfPage || 1} / {pane.pdfPages || 1}
                      </span>
                      <button
                        type="button"
                        disabled={(pane.pdfPage || 1) >= (pane.pdfPages || 1)}
                        onClick={() =>
                          updatePane(pane.id, {
                            pdfPage: Math.min(pane.pdfPages || 1, (pane.pdfPage || 1) + 1),
                          })
                        }
                        className="rounded border border-[var(--line)] bg-[var(--card)] px-2 py-0.5 disabled:opacity-40"
                      >
                        다음 쪽
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updatePane(pane.id, {
                            pdfZoom: Math.max(0.6, Number(((pane.pdfZoom || 1.15) - 0.15).toFixed(2))),
                          })
                        }
                        className="rounded border border-[var(--line)] bg-[var(--card)] p-1"
                      >
                        <ZoomOut className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-11 text-center tabular-nums">
                        {Math.round((pane.pdfZoom || 1.15) * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updatePane(pane.id, {
                            pdfZoom: Math.min(2.5, Number(((pane.pdfZoom || 1.15) + 0.15).toFixed(2))),
                          })
                        }
                        className="rounded border border-[var(--line)] bg-[var(--card)] p-1"
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="min-h-0 flex-1 overflow-auto p-4">
                    <PdfCanvas
                      pdfDoc={pane.pdfDoc}
                      pageNum={pane.pdfPage || 1}
                      zoom={pane.pdfZoom || 1.15}
                    />
                  </div>
                </div>
              ) : pane.previewMd ? (
                <div
                  className="prose prose-sm max-w-none min-h-0 flex-1 overflow-y-auto p-5 text-[13.5px] leading-relaxed [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--gold)] [&_blockquote]:pl-3 [&_blockquote]:text-[var(--ink-soft)]"
                  dangerouslySetInnerHTML={{ __html: markdownToSafeHtml(pane.content) }}
                />
              ) : (
                <textarea
                  value={pane.content}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    updatePane(pane.id, { content: nextVal, dirty: true });
                    if (pane.linkedSermonId) {
                      scheduleSermonSave(pane.linkedSermonId, nextVal);
                    }
                  }}
                  className="min-h-0 flex-1 resize-none border-0 bg-transparent p-4 font-serif text-[14px] leading-relaxed text-[var(--ink)] outline-none"
                />
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
