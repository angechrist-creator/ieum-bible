export type AppMode = 'bible' | 'apocrypha' | 'sermon' | 'office' | 'timeline';

export type DrawerTool = '' | 'search' | 'extract' | 'data' | 'settings' | 'help';

export type PaneKind = '성경역본' | '성경주석' | '코드역본' | '원어사전' | '성경배경';

export type ColumnLetter = 'A' | 'B' | 'C' | 'D';

export type PaneId = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' | 'D1' | 'D2';

export interface BiblePos {
  b: number;
  c: number;
  v: number;
}

export interface BibleDatabaseEntry {
  ext: string;
  rows: Record<number, Record<number, Record<number, string>>>;
}

export interface RegisteredFileInfo {
  name: string;
  kind: PaneKind;
  table: string;
  rows: number;
  source?: 'demo' | 'local';
}

export interface DataStoreState {
  bible: Record<string, BibleDatabaseEntry>;
  lexicon: Record<string, Record<string, string>>;
  files: RegisteredFileInfo[];
}

export interface VerseMark {
  t: 'hl' | 'ul';
  c: string;
  s: number;
  e: number;
}

export type MarksMap = Record<string, VerseMark[]>;

export interface AppSettings {
  Book: number;
  Chapter: number;
  Verse: number;
  SCode: string;
  HbGrkKorean: boolean;
  ExBCVFront: boolean;
  ExBCVPTS: string;
  ExBTextPTS: string;
  ExVersePTS: string;
  ExLineNew: boolean;
  BackColor1: string;
  BackColor2: string;
  BackColor3: string;
  BackColor4: string;
  BackColor5: string;
  BackColor6: string;
  BackColor7: string;
  BackColor8: string;
  FontName: string;
  FontSize: string;
  BodySerif: boolean;
  BCVPTS: string;
  IsBookShow: boolean;
  IsChapterShow: boolean;
  IsBCSpace: boolean;
  ExAfterErase: boolean;
  FontSizeHeb: string;
  FontSizeGrk: string;
  ExVerNameAdd: boolean;
  ExAddVerse: boolean;
  LineHeight: string;
  IndentVerse: string;
  HGPLineHeight: string;
  ColumnBShow: boolean;
  ColumnCShow: boolean;
  ColumnDShow: boolean;
  ColumnRows2A: boolean;
  ColumnRows2B: boolean;
  ColumnRows2C: boolean;
  ColumnRows2D: boolean;
  ColumnSyncA1: boolean;
  ColumnSyncA2: boolean;
  ColumnSyncB1: boolean;
  ColumnSyncB2: boolean;
  ColumnSyncC1: boolean;
  ColumnSyncC2: boolean;
  ColumnSyncD1: boolean;
  ColumnSyncD2: boolean;
  ColumnKindA1: PaneKind;
  ColumnKindA2: PaneKind;
  ColumnKindB1: PaneKind;
  ColumnKindB2: PaneKind;
  ColumnKindC1: PaneKind;
  ColumnKindC2: PaneKind;
  ColumnKindD1: PaneKind;
  ColumnKindD2: PaneKind;
  ColumnSaveA1: string;
  ColumnSaveA2: string;
  ColumnSaveB1: string;
  ColumnSaveB2: string;
  ColumnSaveC1: string;
  ColumnSaveC2: string;
  ColumnSaveD1: string;
  ColumnSaveD2: string;
  STextNewLine: boolean;
  bSearchCCBNewLine: boolean;
  iVerseNumKind: number;
  bBCVTextNewLineEx: boolean;
  bExtractBookNameAbbr: boolean;
  bSearchBookNameAbbr: boolean;
  bExtractCCBNewLine: boolean;
  SearchBCVFront: boolean;
  ShowBottomKnowledgeSheet: boolean;
}

export interface SearchHit {
  book: number;
  chapter: number;
  verse: number;
  btext: string;
}

export interface SermonItem {
  id: string;
  title: string;
  subject: string;
  book: string;
  ch: number;
  vs: number;
  ve: number | '';
  date: string;
  done: boolean;
  doc?: string;
  updatedAt?: string;
}

export interface IeumAsset {
  type: string;
  title: string;
  conf?: Record<string, string>;
  body?: string;
  interp?: string;
  refs?: string;
  src?: string;
  chart?: boolean;
  map?: boolean;
  head?: string[];
  rows?: string[][];
  symbols?: [string, string][];
  cap?: string;
  chips?: [string, string, string, string][];
  line?: string;
  translit?: string;
  words?: [string, string, string, string][];
  svg?: string;
  note?: string;
}

export interface IeumPack {
  pack_id: string;
  book_id: string;
  chapter: number;
  status?: string;
  updated?: string;
  units: Record<string, [string, string[], number | null]>;
  assets: Record<string, IeumAsset>;
}

export interface TimelineEvent {
  id: string;
  era: string;
  testament: 'OT' | 'INTER' | 'NT';
  period: string;
  title: string;
  summary: string;
  figures: string[];
  refLabel: string;
  bookIndex: number;
  chapter: number;
  verse: number;
  significance: string;
}

export interface AppDialog {
  kind: 'alert' | 'confirm';
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}
