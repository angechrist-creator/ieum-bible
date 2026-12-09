import type {
  AppSettings,
  BibleDatabaseEntry,
  DataStoreState,
  PaneKind,
  RegisteredFileInfo,
  SearchHit,
} from '../types/bible';

const BIBLE_RAW = `창세기|창|31,25,24,26,32,22,24,22,29,32,32,20,18,24,21,16,27,33,38,18,34,24,20,67,34,35,46,22,35,43,55,32,20,31,29,43,36,30,23,23,57,38,34,34,28,34,31,22,33,26
출애굽기|출|22,25,22,31,23,30,25,32,35,29,10,51,22,31,27,36,16,27,25,26,36,31,33,18,40,37,21,43,46,38,18,35,23,35,35,38,29,31,43,38
레위기|레|17,16,17,35,19,30,38,36,24,20,47,8,59,57,33,34,16,30,37,27,24,33,44,23,55,46,34
민수기|민|54,34,51,49,31,27,89,26,23,36,35,16,33,45,41,50,13,32,22,29,35,41,30,25,18,65,23,31,40,16,54,42,56,29,34,13
신명기|신|46,37,29,49,33,25,26,20,29,22,32,32,18,29,23,22,20,22,21,20,23,30,25,22,19,19,26,68,29,20,30,52,29,12
여호수아|수|18,24,17,24,15,27,26,35,27,43,23,24,33,15,63,10,18,28,51,9,45,34,16,33
사사기|삿|36,23,31,24,31,40,25,35,57,18,40,15,25,20,20,31,13,31,30,48,25
룻기|룻|22,23,18,22
사무엘상|삼상|28,36,21,22,12,21,17,22,27,27,15,25,23,52,35,23,58,30,24,42,15,23,29,22,44,25,12,25,11,31,13
사무엘하|삼하|27,32,39,12,25,23,29,18,13,19,27,31,39,33,37,23,29,33,43,26,22,51,39,25
열왕기상|왕상|53,46,28,34,18,38,51,66,28,29,43,33,34,31,34,34,24,46,21,43,29,53
열왕기하|왕하|18,25,27,44,27,33,20,29,37,36,21,21,25,29,38,20,41,37,37,21,26,20,37,20,30
역대상|대상|54,55,24,43,26,81,40,40,44,14,47,40,14,17,29,43,27,17,19,8,30,19,32,31,31,32,34,21,30
역대하|대하|17,18,17,22,14,42,22,18,31,19,23,16,22,15,19,14,19,34,11,37,20,12,21,27,28,23,9,27,36,27,21,33,25,33,27,23
에스라|스|11,70,13,24,17,22,28,36,15,44
느헤미야|느|11,20,32,23,19,19,73,18,38,39,36,47,31
에스더|에|22,23,15,17,14,14,10,17,32,3
욥기|욥|22,13,26,21,27,30,21,22,35,22,20,25,28,22,35,22,16,21,29,29,34,30,17,25,6,14,23,28,25,31,40,22,33,37,16,33,24,41,30,24,34,17
시편|시|6,12,8,8,12,10,17,9,20,18,7,8,6,7,5,11,15,50,14,9,13,31,6,10,22,12,14,9,11,12,24,11,22,22,28,12,40,22,13,17,13,11,5,26,17,11,9,14,20,23,19,9,6,7,23,13,11,11,17,12,8,12,11,10,13,20,7,35,36,5,24,20,28,23,10,12,20,72,13,19,16,8,18,12,13,17,7,18,52,17,16,15,5,23,11,13,12,9,9,5,8,28,22,35,45,48,43,13,31,7,10,10,9,8,18,19,2,29,176,7,8,9,4,8,5,6,5,6,8,8,3,18,3,3,21,26,9,8,24,13,10,7,12,15,21,10,20,14,9,6
잠언|잠|33,22,35,27,23,35,27,36,18,32,31,28,25,35,33,33,28,24,29,30,31,29,35,34,28,28,27,28,27,33,31
전도서|전|18,26,22,16,20,12,29,17,18,20,10,14
아가|아|17,17,11,16,16,13,13,14
이사야|사|31,22,26,6,30,13,25,22,21,34,16,6,22,32,9,14,14,7,25,6,17,25,18,23,12,21,13,29,24,33,9,20,24,17,10,22,38,22,8,31,29,25,28,28,25,13,15,22,26,11,23,15,12,17,13,12,21,14,21,22,11,12,19,12,25,24
예레미야|렘|19,37,25,31,31,30,34,22,26,25,23,17,27,22,21,21,27,23,15,18,14,30,40,10,38,24,22,17,32,24,40,44,26,22,19,32,21,28,18,16,18,22,13,30,5,28,7,47,39,46,64,34
예레미야애가|애|22,22,66,22,22
에스겔|겔|28,10,27,17,17,14,27,18,11,22,25,28,23,23,8,63,24,32,14,49,32,31,49,27,17,21,36,26,21,26,18,32,33,31,15,38,28,23,29,49,26,20,27,31,25,24,23,35
다니엘|단|21,49,30,37,31,28,28,27,27,21,45,13
호세아|호|11,23,5,19,15,11,16,14,17,15,12,14,16,9
요엘|욜|20,32,21
아모스|암|15,16,15,13,27,14,17,14,15
오바댜|옵|21
요나|욘|17,10,10,11
미가|미|16,13,12,13,15,16,20
나훔|나|15,13,19
하박국|합|17,20,19
스바냐|습|18,15,20
학개|학|15,23
스가랴|슥|21,13,10,14,11,15,14,23,17,12,17,14,9,21
말라기|말|14,17,18,6
마태복음|마|25,23,17,25,48,34,29,34,38,42,30,50,58,36,39,28,27,35,30,34,46,46,39,51,46,75,66,20
마가복음|막|45,28,35,41,43,56,37,38,50,52,33,44,37,72,47,20
누가복음|눅|80,52,38,44,39,49,50,56,62,42,54,59,35,35,32,31,37,43,48,47,38,71,56,53
요한복음|요|51,25,36,54,47,71,53,59,41,42,57,50,38,31,27,33,26,40,42,31,25
사도행전|행|26,47,26,37,42,15,60,40,43,48,30,25,52,28,41,40,34,28,41,38,40,30,35,27,27,32,44,31
로마서|롬|32,29,31,25,21,23,25,39,33,21,36,21,14,23,33,27
고린도전서|고전|31,16,23,21,13,20,40,13,27,33,34,31,13,40,58,24
고린도후서|고후|24,17,18,18,21,18,16,24,15,18,33,21,14
갈라디아서|갈|24,21,29,31,26,18
에베소서|엡|23,22,21,32,33,24
빌립보서|빌|30,30,21,23
골로새서|골|29,23,25,18
데살로니가전서|살전|10,20,13,18,28
데살로니가후서|살후|12,17,18
디모데전서|딤전|20,15,16,16,25,21
디모데후서|딤후|18,26,17,22
디도서|딛|16,15,15
빌레몬서|몬|25
히브리서|히|14,18,19,16,14,20,28,13,28,39,40,29,25
야고보서|약|27,26,18,17,20
베드로전서|벧전|25,25,22,19,14
베드로후서|벧후|21,22,18
요한일서|요일|10,29,24,21,21
요한이서|요이|13
요한삼서|요삼|15
유다서|유|25
요한계시록|계|20,29,22,11,14,17,17,13,21,11,19,18,18,20,8,21,18,24,21,15,27,21`;

const full: string[] = [];
const short: string[] = [];
const chapters: number[] = [];
const verses: number[][] = [];

BIBLE_RAW.trim()
  .split('\n')
  .forEach((line) => {
    const [f, s, v] = line.split('|');
    full.push(f);
    short.push(s);
    const arr = v.split(',').map(Number);
    verses.push(arr);
    chapters.push(arr.length);
  });

export const Bibleinfo = {
  full,
  short,
  chapters,
  verses,
  getChapterNumber: (b: number) => chapters[b] ?? 0,
  getVerseNumber: (b: number, c: number) => verses[b]?.[c] ?? 0,
  getBookNumber: (s: string) => short.indexOf(s),
  getBookNumberByFull: (f: string) => full.indexOf(f),
  getFullBookName: (b: number) => full[b] ?? '',
  getShortBookName: (b: number) => short[b] ?? '',
  totalVerses: verses.reduce((a, v) => a + v.reduce((x, y) => x + y, 0), 0),
};

export const BOOK_ID_BY_FULL: Record<string, string> = {
  창세기: 'GEN', 출애굽기: 'EXO', 레위기: 'LEV', 민수기: 'NUM', 신명기: 'DEU',
  여호수아: 'JOS', 사사기: 'JDG', 룻기: 'RUT', 사무엘상: '1SA', 사무엘하: '2SA',
  열왕기상: '1KI', 열왕기하: '2KI', 역대상: '1CH', 역대하: '2CH', 에스라: 'EZR',
  느헤미야: 'NEH', 에스더: 'EST', 욥기: 'JOB', 시편: 'PSA', 잠언: 'PRO',
  전도서: 'ECC', 아가: 'SNG', 이사야: 'ISA', 예레미야: 'JER', 예레미야애가: 'LAM',
  에스겔: 'EZK', 다니엘: 'DAN', 호세아: 'HOS', 요엘: 'JOL', 아모스: 'AMO',
  오바댜: 'OBA', 요나: 'JON', 미가: 'MIC', 나훔: 'NAM', 하박국: 'HAB',
  스바냐: 'ZEP', 학개: 'HAG', 스가랴: 'ZEC', 말라기: 'MAL',
  마태복음: 'MAT', 마가복음: 'MRK', 누가복음: 'LUK', 요한복음: 'JHN', 사도행전: 'ACT',
  로마서: 'ROM', 고린도전서: '1CO', 고린도후서: '2CO', 갈라디아서: 'GAL', 에베소서: 'EPH',
  빌립보서: 'PHP', 골로새서: 'COL', 데살로니가전서: '1TH', 데살로니가후서: '2TH',
  디모데전서: '1TI', 디모데후서: '2TI', 디도서: 'TIT', 빌레몬서: 'PHM', 히브리서: 'HEB',
  야고보서: 'JAS', 베드로전서: '1PE', 베드로후서: '2PE', 요한일서: '1JN', 요한이서: '2JN',
  요한삼서: '3JN', 유다서: 'JUD', 요한계시록: 'REV',
};

export const PTS = ['[없음]', '“”', '‘’', '『』', '「」', '()', '<>', '〈〉', '[]', '〔〕', '【】', '{}'];
export const KINDS: PaneKind[] = ['성경역본', '성경주석', '코드역본', '원어사전', '성경배경'];
export const KIND_EXT: Record<PaneKind, string> = {
  성경역본: 'bdb',
  성경주석: 'cdb',
  코드역본: 'sdb',
  원어사전: 'dct',
  성경배경: '',
};
export const EXT_KIND: Record<string, PaneKind> = {
  bdb: '성경역본',
  cdb: '성경주석',
  sdb: '코드역본',
  dct: '원어사전',
};

export const HIDE_NAMES = ['바른성경'];
export const NAME_ALIAS: Record<string, string> = { 재림교주석: '성경관주' };

export function displayName(n: string): string {
  return NAME_ALIAS[n] || n;
}

export function storageName(n: string, bibleStore: Record<string, BibleDatabaseEntry>): string {
  if (bibleStore[n]) return n;
  for (const k in NAME_ALIAS) {
    if (NAME_ALIAS[k] === n && bibleStore[k]) return k;
  }
  return n;
}

export const FONT_OPTIONS: { id: string; label: string; stack: string; isSerif: boolean }[] = [
  { id: 'Noto Serif KR', label: '노토 명조 (Noto Serif KR)', stack: '"Noto Serif KR", "Nanum Myeongjo", Georgia, serif', isSerif: true },
  { id: 'Gowun Batang', label: '고운 바탕 (Gowun Batang)', stack: '"Gowun Batang", "Noto Serif KR", serif', isSerif: true },
  { id: 'Nanum Myeongjo', label: '나눔명조 (Nanum Myeongjo)', stack: '"Nanum Myeongjo", "Noto Serif KR", serif', isSerif: true },
  { id: 'Pretendard', label: '프리텐다드 (Pretendard)', stack: '"Pretendard", "Noto Sans KR", sans-serif', isSerif: false },
  { id: 'Noto Sans KR', label: '노토 산스 (Noto Sans KR)', stack: '"Noto Sans KR", "Pretendard", sans-serif', isSerif: false },
  { id: 'Gowun Dodum', label: '고운 돋움 (Gowun Dodum)', stack: '"Gowun Dodum", "Noto Sans KR", sans-serif', isSerif: false },
  { id: 'Nanum Gothic', label: '나눔고딕 (Nanum Gothic)', stack: '"Nanum Gothic", "Malgun Gothic", sans-serif', isSerif: false },
  { id: 'Malgun Gothic', label: '맑은 고딕 (시스템)', stack: '"Malgun Gothic", "Apple SD Gothic Neo", sans-serif', isSerif: false },
  { id: 'Batang', label: '바탕체 (시스템)', stack: '"Batang", "AppleMyungjo", Georgia, serif', isSerif: true },
];

export const DEFAULT_SETTINGS: AppSettings = {
  Book: 0,
  Chapter: 0,
  Verse: 0,
  SCode: 'H1',
  HbGrkKorean: true,
  ExBCVFront: true,
  ExBCVPTS: '()',
  ExBTextPTS: '[없음]',
  ExVersePTS: '()',
  ExLineNew: false,
  BackColor1: '#f5efe2',
  BackColor2: '#f4efe0',
  BackColor3: '#f3eee0',
  BackColor4: '#f4efe1',
  BackColor5: '#f2ecdb',
  BackColor6: '#f1ecdd',
  BackColor7: '#f3ecdc',
  BackColor8: '#f0ebd9',
  FontName: 'Noto Serif KR',
  FontSize: '12',
  BodySerif: true,
  BCVPTS: '[없음]',
  IsBookShow: false,
  IsChapterShow: false,
  IsBCSpace: true,
  ExAfterErase: true,
  FontSizeHeb: '18',
  FontSizeGrk: '17',
  ExVerNameAdd: true,
  ExAddVerse: true,
  LineHeight: '1.6',
  IndentVerse: '1',
  HGPLineHeight: '2.1',
  ColumnBShow: true,
  ColumnCShow: true,
  ColumnDShow: true,
  ColumnRows2A: false,
  ColumnRows2B: false,
  ColumnRows2C: false,
  ColumnRows2D: false,
  ColumnSyncA1: true,
  ColumnSyncA2: true,
  ColumnSyncB1: true,
  ColumnSyncB2: true,
  ColumnSyncC1: true,
  ColumnSyncC2: true,
  ColumnSyncD1: true,
  ColumnSyncD2: true,
  ColumnKindA1: '성경역본',
  ColumnKindA2: '성경역본',
  ColumnKindB1: '성경주석',
  ColumnKindB2: '성경주석',
  ColumnKindC1: '코드역본',
  ColumnKindC2: '코드역본',
  ColumnKindD1: '원어사전',
  ColumnKindD2: '원어사전',
  ColumnSaveA1: '개역한글',
  ColumnSaveA2: '영어성경',
  ColumnSaveB1: '원어분해',
  ColumnSaveB2: '성경관주',
  ColumnSaveC1: '원어성경',
  ColumnSaveC2: '원어성경',
  ColumnSaveD1: '한글원어사전',
  ColumnSaveD2: '영문원어사전',
  STextNewLine: false,
  bSearchCCBNewLine: true,
  iVerseNumKind: 1,
  bBCVTextNewLineEx: false,
  bExtractBookNameAbbr: false,
  bSearchBookNameAbbr: true,
  bExtractCCBNewLine: true,
  SearchBCVFront: true,
  ShowBottomKnowledgeSheet: false,
};

export function parseBCV(
  rawInput: string,
  curBook: number,
  curChapter: number,
  curVerse: number
): { book: number; chapter: number; verse: number } | { error: string } | null {
  const s = (rawInput || '').trim().replace(/\s+/g, ' ');
  if (!s) return null;
  const m = s.match(/^([^\d]*)\s*(\d+)?\s*[:：]?\s*(\d+)?$/);
  if (!m) return { error: '형식이 올바르지 않습니다. 예: 잠 7:9 또는 7:9' };

  const name = (m[1] || '').trim();
  const a = m[2];
  const b = m[3];

  let book = curBook;
  if (name) {
    let i = Bibleinfo.short.indexOf(name);
    if (i < 0) i = Bibleinfo.full.indexOf(name);
    if (i < 0) i = Bibleinfo.full.findIndex((f) => f.startsWith(name));
    if (i < 0) return { error: '찾는 성경 책명이 없습니다.' };
    book = i;
  }

  let chap = curChapter;
  let verse = curVerse;
  if (a != null && b != null) {
    chap = Number(a) - 1;
    verse = Number(b) - 1;
  } else if (a != null) {
    if (name) {
      chap = Number(a) - 1;
      verse = 0;
    } else {
      verse = Number(a) - 1;
    }
  }

  if (chap < 0 || chap >= Bibleinfo.getChapterNumber(book)) {
    return { error: '장수 범위를 초과하였습니다.' };
  }
  if (verse < 0 || verse >= Bibleinfo.getVerseNumber(book, chap)) {
    return { error: '절수 범위를 초과하였습니다.' };
  }

  return { book, chapter: chap, verse };
}

export function wrapPTS(s: string, pts: string): string {
  return !pts || pts === '[없음]' ? s : pts[0] + s + pts[1];
}

export function bcvLabel(
  book: number,
  chap: number,
  verse: number,
  settings: AppSettings,
  opt: { abbr?: boolean; forceBook?: boolean; forceChapter?: boolean } = {}
): string {
  const abbr = opt.abbr !== undefined ? opt.abbr : !settings.IsBookShow;
  let s = '';
  if (opt.forceBook || settings.IsBookShow) {
    s += abbr ? Bibleinfo.getShortBookName(book) : Bibleinfo.getFullBookName(book);
    if (settings.IsBCSpace) s += ' ';
  }
  if (opt.forceChapter || settings.IsChapterShow || opt.forceBook) {
    s += `${chap + 1}:`;
  }
  s += `${verse + 1}`;
  return s;
}

export function getStoreNames(store: DataStoreState, kind: PaneKind): string[] {
  if (kind === '성경배경') return [];
  if (kind === '원어사전') return Object.keys(store.lexicon);
  const ext = KIND_EXT[kind];
  return Object.keys(store.bible).filter((n) => store.bible[n].ext === ext);
}

export function getChapterRows(
  store: DataStoreState,
  name: string,
  book: number,
  chap: number
): Record<number, string> | null {
  const entry = store.bible[name];
  if (!entry) return null;
  return entry.rows[book]?.[chap] ?? null;
}

export function getVerseText(
  store: DataStoreState,
  name: string,
  book: number,
  chap: number,
  verse: number
): string | null {
  const c = getChapterRows(store, name, book, chap);
  return c ? (c[verse] ?? null) : null;
}

export function findVerses(
  store: DataStoreState,
  name: string,
  words: string[],
  b1: number,
  b2: number,
  caseSensitive = false
): SearchHit[] {
  const b = store.bible[name];
  if (!b) return [];
  const out: SearchHit[] = [];
  const lo = Math.min(b1, b2);
  const hi = Math.max(b1, b2);
  const normalizedWords = caseSensitive ? words : words.map((w) => w.toLowerCase());

  for (let bk = lo; bk <= hi; bk++) {
    const bb = b.rows[bk];
    if (!bb) continue;
    const chKeys = Object.keys(bb).map(Number).sort((x, y) => x - y);
    for (const ch of chKeys) {
      const vv = bb[ch];
      const vKeys = Object.keys(vv).map(Number).sort((x, y) => x - y);
      for (const v of vKeys) {
        const t = vv[v];
        const hay = caseSensitive ? t : t.toLowerCase();
        if (normalizedWords.every((w) => hay.includes(w))) {
          out.push({ book: bk, chapter: ch, verse: v, btext: t });
        }
      }
    }
  }
  return out;
}

export function createDemoStore(): DataStoreState {
  const mk = (
    ext: string,
    gen: (put: (b: number, c: number, v: number, t: string) => void) => void
  ): BibleDatabaseEntry => {
    const rows: Record<number, Record<number, Record<number, string>>> = {};
    const put = (b: number, c: number, v: number, t: string) => {
      rows[b] = rows[b] || {};
      rows[b][c] = rows[b][c] || {};
      rows[b][c][v] = t;
    };
    gen(put);
    return { ext, rows };
  };

  const PRO7 = [
    '내 아들아 내 말을 지키며 내 계명을 간직하라',
    '내 계명을 지켜 살며 내 법을 네 눈동자처럼 지키라',
    '이것을 네 손가락에 매며 이것을 네 마음판에 새기라',
    '지혜에게 너는 내 누이라 하며 명철에게 너는 내 친족이라 하라',
    '그리하면 이것이 너를 지켜서 음녀에게, 말로 호리는 이방 계집에게 빠지지 않게 하리라',
    '내가 내 집 들창으로, 살창으로 내다 보다가',
    '어리석은 자 중에, 소년 중에 한 지혜 없는 자를 보았노라',
    '그가 거리를 지나 음녀의 골목 모퉁이로 가까이 하여 그의 집으로 가는데',
    '저물 때, 황혼 때, 깊은 밤 흑암 중에라',
  ];

  const krBible = mk('bdb', (put) => {
    PRO7.forEach((t, i) => put(19, 6, i, t));
    put(0, 0, 0, '태초에 하나님이 천지를 창조하시니라');
    put(0, 0, 1, '땅이 혼돈하고 공허하며 흑암이 깊음 위에 있고 하나님의 신은 수면에 운행하시니라');
    put(0, 0, 2, '하나님이 가라사대 빛이 있으라 하시매 빛이 있었고');
    put(0, 11, 0, '여호와께서 아브람에게 이르시되 너는 너의 본토 친척 아비 집을 떠나 내가 네게 지시할 땅으로 가라');
    put(18, 118, 104, '주의 말씀은 내 발에 등이요 내 길에 빛이니이다');
    put(18, 118, 109, '나의 생명이 항상 위경에 있사오나 주의 법을 잊지 아니하나이다');
    put(42, 2, 15, '하나님이 세상을 이처럼 사랑하사 독생자를 주셨으니 이는 저를 믿는 자마다 멸망치 않고 영생을 얻게 하려 하심이니라');
  });

  const enBible = mk('bdb', (put) => {
    put(0, 0, 0, 'In the beginning, God created the heavens and the earth.');
    put(0, 0, 1, 'The earth was formless and empty. Darkness was on the surface of the deep and God’s Spirit was hovering over the surface of the waters.');
    put(0, 0, 2, 'God said, “Let there be light,” and there was light.');
    put(42, 2, 15, 'For God so loved the world, that he gave his one and only Son, that whoever believes in him should not perish, but have eternal life.');
  });

  const origParsing = mk('cdb', (put) => {
    put(
      0,
      0,
      0,
      '[בְּרֵאשִׁית] <W H7225> @ 전치사+명사·여성·단수·절대형 # 처음, 태초 · beginning*' +
        '[בָּרָא] <W H1254> @ 동사·칼·완료·3인칭·남성·단수 # 창조하다 · create*' +
        '[אֱלֹהִים] <W H430> @ 명사·남성·복수·절대형 # 하나님 · god(s)*' +
        '[אֵת] <W H853> @ 목적격 표지 # (목적어 표지)*' +
        '[הַשָּׁמַיִם] <W H8064> @ 정관사+명사·남성·복수·절대형 # 하늘 · heaven*' +
        '[וְאֵת] <W H853> @ 접속사+목적격 표지 # 그리고*' +
        '[הָאָרֶץ] <W H776> @ 정관사+명사·여성·단수·절대형 # 땅 · earth*'
    );
  });

  const crossRef = mk('cdb', (put) => {
    put(0, 0, 0, '→ 요 1:1-3 · 히 11:3 · 계 4:11');
    put(0, 11, 0, '→ 행 7:2-3 · 히 11:8 · 갈 3:8');
    put(18, 118, 104, '→ 시 119:130 · 잠 6:23 · 벧후 1:19');
    put(18, 118, 109, '→ 시 119:110 · 시 140:5 · 렘 18:22');
    put(42, 2, 15, '→ 롬 5:8 · 요일 4:9-10 · 요 3:36');
  });

  const origCode = mk('sdb', (put) => {
    put(0, 0, 0, 'בְּרֵאשִׁית <W H7225> בָּרָא <W H1254> אֱלֹהִים <W H430> אֵת <W H853> הַשָּׁמַיִם <W H8064> וְאֵת <W H853> הָאָרֶץ <W H776>');
    put(42, 2, 15, 'Οὕτως <W G3779> γὰρ <W G1063> ἠγάπησεν <W G25> ὁ <W G3588> θεὸς <W G2316> τὸν <W G3588> κόσμον <W G2889>');
  });

  const countRows = (entry: BibleDatabaseEntry) => {
    let n = 0;
    for (const chaps of Object.values(entry.rows)) {
      for (const verses of Object.values(chaps)) {
        n += Object.keys(verses).length;
      }
    }
    return n;
  };

  const files: RegisteredFileInfo[] = [
    { name: '개역한글', kind: '성경역본', table: 'bible', rows: countRows(krBible), source: 'demo' },
    { name: '영어성경', kind: '성경역본', table: 'bible', rows: countRows(enBible), source: 'demo' },
    { name: '원어분해', kind: '성경주석', table: 'bible', rows: countRows(origParsing), source: 'demo' },
    { name: '성경관주', kind: '성경주석', table: 'bible', rows: countRows(crossRef), source: 'demo' },
    { name: '원어성경', kind: '코드역본', table: 'bible', rows: countRows(origCode), source: 'demo' },
    { name: '한글원어사전', kind: '원어사전', table: 'lexicon', rows: 12, source: 'demo' },
    { name: '영문원어사전', kind: '원어사전', table: 'lexicon', rows: 12, source: 'demo' },
  ];

  return {
    bible: {
      개역한글: krBible,
      영어성경: enBible,
      원어분해: origParsing,
      성경관주: crossRef,
      원어성경: origCode,
    },
    lexicon: {
      한글원어사전: {
        H1: 'אָב^(아버지, 조상) father, chief, originator.',
        H776: 'אֶרֶץ^(땅, 지면, 나라) earth, land.',
        H853: 'אֵת^(목적격 표지) untranslated sign of direct object.',
        H1254: 'בָּרָא^(창조하다) create, shape — 주어는 언제나 하나님이다.',
        H430: 'אֱלֹהִים^(하나님) god(s); 위엄의 복수형.',
        H7225: 'רֵאשִׁית^(처음, 태초) beginning, first, chief.',
        H8064: 'שָׁמַיִם^(하늘, 창공) heaven, sky.',
        H8451: 'תּוֹרָה^(율법, 가르침) direction, instruction, law.',
        G25: 'ἀγαπάω^(사랑하다) to love (의지적·희생적 사랑).',
        G2316: 'θεός^(하나님, 신) God, deity.',
        G2889: 'κόσμος^(세상, 우주) world, ordered system.',
        G3439: 'μονογενής^(독생하신, 유일한) only-begotten, unique.',
      },
      영문원어사전: {
        H1: 'אָב^father, ancestor, originator.',
        H776: 'אֶרֶץ^earth, land, country.',
        H853: 'אֵת^sign of the definite direct object.',
        H1254: 'בָּרָא^to create, shape, form — always with God as subject.',
        H430: 'אֱלֹהִים^God, gods; plural of majesty.',
        H7225: 'רֵאשִׁית^beginning, first, chief.',
        H8064: 'שָׁמַיִם^heaven, heavens, sky.',
        H8451: 'תּוֹרָה^direction, instruction, law.',
        G25: 'ἀγαπάω^to love, in a social or moral sense.',
        G2316: 'θεός^God, deity.',
        G2889: 'κόσμος^world, ordered system.',
        G3439: 'μονογενής^only-begotten, one of a kind.',
      },
    },
    files,
  };
}
