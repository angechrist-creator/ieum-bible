import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileEdit,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Bibleinfo } from '../data/bibleInfo';
import type { AppDialog, SermonItem } from '../types/bible';

const SUBJECTS = ['주일예배', '수요예배', '새벽예배', '특별예배', '기타'];

interface SermonStageProps {
  sermons: SermonItem[];
  subView: 'home' | 'list';
  onSaveSermons: (next: SermonItem[]) => void;
  onOpenInOffice: (item: SermonItem) => void;
  onOpenBibleRef: (b: number, c: number, v: number) => void;
  onDialog: (d: AppDialog) => void;
  onNotify: (msg: string, kind?: 'info' | 'warn') => void;
}

export function SermonStage({
  sermons,
  subView,
  onSaveSermons,
  onOpenInOffice,
  onOpenBibleRef,
  onDialog,
  onNotify,
}: SermonStageProps) {
  const [ym, setYm] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [groupBy, setGroupBy] = useState<'subject' | 'book'>('subject');
  const [editing, setEditing] = useState<Partial<SermonItem> | null>(null);

  const [year, month] = ym.split('-').map(Number);
  const firstDow = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const shiftMonth = (delta: number) => {
    let y = year;
    let m = month + delta;
    if (m < 1) {
      m = 12;
      y--;
    } else if (m > 12) {
      m = 1;
      y++;
    }
    setYm(`${y}-${String(m).padStart(2, '0')}`);
  };

  const monthItems = useMemo(
    () => sermons.filter((x) => (x.date || '').startsWith(ym)),
    [sermons, ym]
  );

  const byDay = useMemo(() => {
    const map: Record<number, SermonItem[]> = {};
    for (const x of monthItems) {
      const day = Number(x.date.slice(8, 10));
      if (!map[day]) map[day] = [];
      map[day].push(x);
    }
    return map;
  }, [monthItems]);

  const doneCount = monthItems.filter((x) => x.done).length;
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  })();

  const groupedList = useMemo(() => {
    const map: Record<string, SermonItem[]> = {};
    for (const s of sermons) {
      const key = groupBy === 'subject' ? s.subject || '기타' : s.book || '미정';
      if (!map[key]) map[key] = [];
      map[key].push(s);
    }
    return Object.entries(map).map(([k, list]) => [
      k,
      [...list].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    ]) as [string, SermonItem[]][];
  }, [sermons, groupBy]);

  const openEditor = (existing: SermonItem | null, defaultDate?: string) => {
    if (existing) {
      setEditing({ ...existing });
    } else {
      setEditing({
        id: '',
        title: '',
        subject: '주일예배',
        book: '창세기',
        ch: 1,
        vs: 1,
        ve: '',
        date: defaultDate || todayStr,
        done: false,
      });
    }
  };

  const saveEditing = () => {
    if (!editing) return;
    if (!editing.title?.trim()) {
      onNotify('설교 제목을 입력하세요.', 'warn');
      return;
    }
    const nowId = editing.id || `ser_${Date.now()}`;
    const nextItem: SermonItem = {
      id: nowId,
      title: editing.title.trim(),
      subject: editing.subject || '주일예배',
      book: editing.book || '창세기',
      ch: Math.max(1, Number(editing.ch) || 1),
      vs: Math.max(1, Number(editing.vs) || 1),
      ve: editing.ve ? Math.max(1, Number(editing.ve)) : '',
      date: editing.date || todayStr,
      done: Boolean(editing.done),
      doc: editing.doc,
      updatedAt: new Date().toISOString(),
    };

    const exists = sermons.some((x) => x.id === nowId);
    const next = exists
      ? sermons.map((x) => (x.id === nowId ? nextItem : x))
      : [...sermons, nextItem];
    onSaveSermons(next);
    setEditing(null);
    onNotify(exists ? '설교 정보를 수정했습니다.' : '새 설교를 등록했습니다.');
  };

  const formatRef = (it: SermonItem) =>
    `${it.book} ${it.ch}:${it.vs}${it.ve && it.ve !== it.vs ? `-${it.ve}` : ''}`;

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--night)] p-5">
      {subView === 'home' ? (
        <div className="mx-auto max-w-6xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold tracking-wider text-[var(--gold)]">설교 준비</div>
              <h1 className="text-xl font-bold text-[var(--navy)]">설교 캘린더</h1>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="rounded-lg border border-[var(--line)] bg-[var(--card)] p-1.5 text-[var(--navy)] hover:bg-[var(--paper)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[96px] text-center text-sm font-bold text-[var(--navy)] tabular-nums">
                {year}년 {month}월
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="rounded-lg border border-[var(--line)] bg-[var(--card)] p-1.5 text-[var(--navy)] hover:bg-[var(--paper)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => openEditor(null, `${ym}-01`)}
                className="ml-2 inline-flex items-center gap-1 rounded-lg bg-[var(--gold)] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" /> 새 설교
              </button>
            </div>
          </div>

          <p className="text-xs text-[var(--ink-soft)]">
            등록된 설교를 누르면 이음오피스 편집기로 열리며, 빈 날짜 칸을 누르면 해당 날짜로 새 설교를
            등록합니다.
          </p>

          <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--card)] shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-soft)] bg-[var(--paper)] px-4 py-2 text-xs">
              <span className="tabular-nums">
                이 달 계획 <b className="text-[var(--gold)]">{monthItems.length - doneCount}</b>편 ·
                설교 완료 <b className="text-[#4E7A5F]">{doneCount}</b>편
              </span>
              <div className="flex items-center gap-3 text-[11px] text-[var(--ink-soft)]">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[var(--gold-soft)] border border-[var(--gold)]" />
                  계획됨
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#E6F1EA] border border-[#4E7A5F]" />
                  설교 완료
                </span>
              </div>
            </div>

            <div className="grid grid-cols-7 border-b border-[var(--line-soft)] bg-[var(--paper)]/60 text-center text-xs font-bold">
              {['일', '월', '화', '수', '목', '금', '토'].map((w, idx) => (
                <div
                  key={w}
                  className={`py-2 ${
                    idx === 0 ? 'text-[var(--danger)]' : idx === 6 ? 'text-[var(--blue)]' : 'text-[var(--navy)]'
                  }`}
                >
                  {w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-[var(--line-soft)]">
              {Array.from({ length: firstDow }, (_, i) => (
                <div key={`pad-${i}`} className="min-h-[92px] bg-[var(--night)]/50 p-1.5" />
              ))}

              {Array.from({ length: daysInMonth }, (_, i) => {
                const day = i + 1;
                const ds = `${ym}-${String(day).padStart(2, '0')}`;
                const dow = (firstDow + day - 1) % 7;
                const dayItems = byDay[day] || [];
                const isToday = ds === todayStr;

                return (
                  <div
                    key={day}
                    onClick={() => openEditor(null, ds)}
                    className="min-h-[92px] cursor-pointer p-1.5 transition-colors hover:bg-[var(--paper)]"
                  >
                    <div
                      className={`mb-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                        isToday
                          ? 'bg-[var(--navy)] text-white'
                          : dow === 0
                            ? 'text-[var(--danger)]'
                            : dow === 6
                              ? 'text-[var(--blue)]'
                              : 'text-[var(--ink-soft)]'
                      }`}
                    >
                      {day}
                    </div>
                    <div className="space-y-1">
                      {dayItems.map((it) => (
                        <button
                          key={it.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenInOffice(it);
                          }}
                          className={`block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-semibold transition-colors ${
                            it.done
                              ? 'bg-[#E6F1EA] text-[#2F5E41] border border-[#4E7A5F]/40'
                              : 'bg-[var(--gold-soft)] text-[var(--navy)] border border-[var(--gold)]/40'
                          }`}
                          title={`${it.title} (${formatRef(it)})`}
                        >
                          {it.title}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {sermons.length === 0 && (
            <p className="py-6 text-center text-xs text-[var(--ink-soft)]">
              아직 등록된 설교가 없습니다. <b>＋ 새 설교</b> 버튼이나 날짜 칸을 눌러 첫 설교를 등록해
              보세요.
            </p>
          )}
        </div>
      ) : (
        /* Sermon List View */
        <div className="mx-auto max-w-5xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold tracking-wider text-[var(--gold)]">설교 목록</div>
              <h1 className="text-xl font-bold text-[var(--navy)]">설교 관리 ({sermons.length}편)</h1>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-lg border border-[var(--line)] bg-[var(--card)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setGroupBy('subject')}
                  className={`rounded-md px-3 py-1 font-semibold ${
                    groupBy === 'subject' ? 'bg-[var(--navy)] text-white' : 'text-[var(--ink-soft)]'
                  }`}
                >
                  주제별
                </button>
                <button
                  type="button"
                  onClick={() => setGroupBy('book')}
                  className={`rounded-md px-3 py-1 font-semibold ${
                    groupBy === 'book' ? 'bg-[var(--navy)] text-white' : 'text-[var(--ink-soft)]'
                  }`}
                >
                  성경별
                </button>
              </div>
              <button
                type="button"
                onClick={() => openEditor(null)}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--gold)] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" /> 새 설교
              </button>
            </div>
          </div>

          {groupedList.length === 0 ? (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-10 text-center text-xs text-[var(--ink-soft)]">
              등록된 설교가 없습니다.
            </div>
          ) : (
            groupedList.map(([grp, list]) => (
              <section
                key={grp}
                className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--card)] shadow-xs"
              >
                <header className="flex items-center justify-between border-b border-[var(--line-soft)] bg-[var(--paper)] px-4 py-2">
                  <h2 className="text-xs font-bold text-[var(--navy)]">{grp}</h2>
                  <span className="text-[11px] font-semibold text-[var(--ink-soft)] tabular-nums">
                    {list.length}편
                  </span>
                </header>
                <div className="divide-y divide-[var(--line-soft)]">
                  {list.map((it) => (
                    <div
                      key={it.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 hover:bg-[var(--paper)]/60"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            onSaveSermons(
                              sermons.map((x) =>
                                x.id === it.id ? { ...x, done: !x.done } : x
                              )
                            )
                          }
                          title={it.done ? '설교 완료 (클릭하여 계획으로)' : '계획 중 (클릭하여 완료)'}
                          className={`shrink-0 ${
                            it.done ? 'text-[#4E7A5F]' : 'text-[var(--stone)] hover:text-[var(--gold)]'
                          }`}
                        >
                          {it.done ? (
                            <CheckCircle2 className="h-4 w-4" />
                          ) : (
                            <Clock className="h-4 w-4" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-[var(--navy)]">
                            {it.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--ink-soft)]">
                            <span className="tabular-nums">{it.date}</span>
                            <span>·</span>
                            <button
                              type="button"
                              onClick={() => {
                                const bIdx = Bibleinfo.getBookNumberByFull(it.book);
                                if (bIdx >= 0) {
                                  onOpenBibleRef(
                                    bIdx,
                                    Math.max(0, (Number(it.ch) || 1) - 1),
                                    Math.max(0, (Number(it.vs) || 1) - 1)
                                  );
                                }
                              }}
                              className="font-semibold text-[var(--blue)] hover:underline"
                            >
                              {formatRef(it)}
                            </button>
                            {it.doc && (
                              <span className="rounded bg-[var(--gold-soft)] px-1.5 py-0.2 text-[10px] font-bold text-[var(--gold)]">
                                원고 저장됨
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenInOffice(it)}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--gold-soft)]"
                        >
                          <FileEdit className="h-3 w-3" /> 오피스에서 쓰기
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditor(it)}
                          className="rounded-md border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--night-2)]"
                        >
                          수정
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onDialog({
                              kind: 'confirm',
                              title: '설교 삭제',
                              message: `"${it.title}" 설교를 삭제하시겠습니까?`,
                              onConfirm: () => {
                                onSaveSermons(sermons.filter((x) => x.id !== it.id));
                                onNotify('설교를 삭제했습니다.');
                              },
                            })
                          }
                          className="rounded-md p-1.5 text-[var(--ink-soft)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      )}

      {/* Sermon Create / Edit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditing(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--card)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line-soft)] bg-[var(--paper)] px-4 py-3">
              <h3 className="text-sm font-bold text-[var(--navy)]">
                {editing.id ? '설교 정보 수정' : '새 설교 등록'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded p-1 text-[var(--ink-soft)] hover:bg-[var(--night-2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-[var(--navy)]">설교 제목</span>
                <input
                  type="text"
                  value={editing.title || ''}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  placeholder="예: 말씀으로 시작되는 새 창조"
                  className="w-full rounded-lg border border-[var(--line)] px-3 py-1.5"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="font-semibold text-[var(--navy)]">날짜</span>
                  <input
                    type="date"
                    value={editing.date || ''}
                    onChange={(e) => setEditing({ ...editing, date: e.target.value })}
                    className="w-full rounded-lg border border-[var(--line)] px-2.5 py-1.5"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-[var(--navy)]">예배 구분</span>
                  <select
                    value={editing.subject || '주일예배'}
                    onChange={(e) => setEditing({ ...editing, subject: e.target.value })}
                    className="w-full rounded-lg border border-[var(--line)] px-2.5 py-1.5"
                  >
                    {SUBJECTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-[1.6fr_0.7fr_0.7fr_0.7fr] gap-1.5">
                <label className="block space-y-1">
                  <span className="font-semibold text-[var(--navy)]">성경</span>
                  <select
                    value={editing.book || '창세기'}
                    onChange={(e) => setEditing({ ...editing, book: e.target.value })}
                    className="w-full rounded-lg border border-[var(--line)] px-2 py-1.5"
                  >
                    {Bibleinfo.full.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-[var(--navy)]">장</span>
                  <input
                    type="number"
                    min={1}
                    value={editing.ch ?? 1}
                    onChange={(e) => setEditing({ ...editing, ch: Number(e.target.value) })}
                    className="w-full rounded-lg border border-[var(--line)] px-2 py-1.5"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-[var(--navy)]">시작절</span>
                  <input
                    type="number"
                    min={1}
                    value={editing.vs ?? 1}
                    onChange={(e) => setEditing({ ...editing, vs: Number(e.target.value) })}
                    className="w-full rounded-lg border border-[var(--line)] px-2 py-1.5"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-[var(--navy)]">끝절</span>
                  <input
                    type="number"
                    min={1}
                    placeholder="-"
                    value={editing.ve ?? ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        ve: e.target.value ? Number(e.target.value) : '',
                      })
                    }
                    className="w-full rounded-lg border border-[var(--line)] px-2 py-1.5"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 pt-1 font-medium">
                <input
                  type="checkbox"
                  checked={Boolean(editing.done)}
                  onChange={(e) => setEditing({ ...editing, done: e.target.checked })}
                />
                설교 완료 표시
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--line-soft)] bg-[var(--paper)] px-4 py-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-[var(--line)] bg-[var(--card)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)]"
              >
                취소
              </button>
              <button
                type="button"
                onClick={saveEditing}
                className="rounded-lg bg-[var(--navy)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--navy-soft)]"
              >
                저장
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
