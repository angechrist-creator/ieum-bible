import {
  BookOpen,
  CalendarDays,
  Database,
  FileText,
  HelpCircle,
  ListChecks,
  PackagePlus,
  Scissors,
  Search,
  Settings,
} from 'lucide-react';
import type { AppMode, DrawerTool } from '../types/bible';

interface RailProps {
  mode: AppMode;
  activeTool: DrawerTool;
  sermonSub: 'home' | 'list';
  onSelectTool: (t: DrawerTool) => void;
  onSelectSermonSub: (sub: 'home' | 'list') => void;
  onOpenSermonSearch: () => void;
}

export function Rail({
  mode,
  activeTool,
  sermonSub,
  onSelectTool,
  onSelectSermonSub,
  onOpenSermonSearch,
}: RailProps) {
  const toggleTool = (t: Exclude<DrawerTool, ''>) => {
    onSelectTool(activeTool === t ? '' : t);
  };

  const btnCls = (on: boolean) =>
    `flex w-11 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-semibold transition-colors ${
      on
        ? 'bg-[var(--navy)] text-white shadow-xs'
        : 'text-[var(--ink-soft)] hover:bg-[var(--night-2)] hover:text-[var(--navy)]'
    }`;

  return (
    <aside className="flex w-14 shrink-0 flex-col items-center justify-between border-r border-[var(--line)] bg-[var(--paper)] py-2.5">
      <div className="flex flex-col items-center gap-1.5">
        {mode === 'bible' && (
          <>
            <button
              type="button"
              onClick={() => onSelectTool('')}
              className={btnCls(activeTool === '')}
              title="성경 본문 보기"
            >
              <BookOpen className="h-4 w-4" />
              <span>본문</span>
            </button>
            <button
              type="button"
              onClick={() => toggleTool('search')}
              className={btnCls(activeTool === 'search')}
              title="성구 · 원어코드 검색 (F6/F7)"
            >
              <Search className="h-4 w-4" />
              <span>검색</span>
            </button>
            <button
              type="button"
              onClick={() => toggleTool('extract')}
              className={btnCls(activeTool === 'extract')}
              title="성경절 추출 (F8)"
            >
              <Scissors className="h-4 w-4" />
              <span>추출</span>
            </button>
            <button
              type="button"
              onClick={() => toggleTool('data')}
              className={btnCls(activeTool === 'data')}
              title="성경/주석/사전 파일 등록"
            >
              <Database className="h-4 w-4" />
              <span>데이터</span>
            </button>
          </>
        )}

        {mode === 'sermon' && (
          <>
            <button
              type="button"
              onClick={() => onSelectSermonSub('home')}
              className={btnCls(sermonSub === 'home')}
              title="설교 캘린더"
            >
              <CalendarDays className="h-4 w-4" />
              <span>캘린더</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectSermonSub('list')}
              className={btnCls(sermonSub === 'list')}
              title="설교 목록 관리"
            >
              <ListChecks className="h-4 w-4" />
              <span>설교관리</span>
            </button>
            <button
              type="button"
              onClick={onOpenSermonSearch}
              className={btnCls(false)}
              title="설교문 통합 검색"
            >
              <Search className="h-4 w-4" />
              <span>설교검색</span>
            </button>
          </>
        )}

        {mode === 'office' && (
          <>
            <button type="button" className={btnCls(true)} title="문서 작업실">
              <FileText className="h-4 w-4" />
              <span>작업실</span>
            </button>
            <button
              type="button"
              onClick={onOpenSermonSearch}
              className={btnCls(false)}
              title="설교문 통합 검색"
            >
              <Search className="h-4 w-4" />
              <span>설교검색</span>
            </button>
          </>
        )}

        {mode === 'apocrypha' && (
          <button
            type="button"
            onClick={() => onSelectTool('')}
            className={btnCls(activeTool === '')}
            title="구약 외경 · 제2경전 읽기"
          >
            <BookOpen className="h-4 w-4" />
            <span>외경</span>
          </button>
        )}

        {mode === 'timeline' && (
          <button
            type="button"
            onClick={() => onSelectTool('')}
            className={btnCls(activeTool === '')}
            title="성경 타임라인"
          >
            <BookOpen className="h-4 w-4" />
            <span>연대기</span>
          </button>
        )}
      </div>

      <div className="flex flex-col items-center gap-1.5 border-t border-[var(--line-soft)] pt-2">
        <button
          type="button"
          onClick={() => toggleTool('packs')}
          className={btnCls(activeTool === 'packs')}
          title="이음 지식 팩 업데이트"
        >
          <PackagePlus className="h-4 w-4" />
          <span>자료팩</span>
        </button>
        <button
          type="button"
          onClick={() => toggleTool('settings')}
          className={btnCls(activeTool === 'settings')}
          title="환경 설정 (F11)"
        >
          <Settings className="h-4 w-4" />
          <span>설정</span>
        </button>
        <button
          type="button"
          onClick={() => toggleTool('help')}
          className={btnCls(activeTool === 'help')}
          title="도움말 · 단축키 (F1)"
        >
          <HelpCircle className="h-4 w-4" />
          <span>도움말</span>
        </button>
      </div>
    </aside>
  );
}
