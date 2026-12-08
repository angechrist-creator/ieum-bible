import { EXT_KIND } from '../data/bibleInfo';
import type { BibleDatabaseEntry, PaneKind } from '../types/bible';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let sqlPromise: Promise<any> | null = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function loadSqlJs(): Promise<any> {
  if (sqlPromise) return sqlPromise;
  sqlPromise = new Promise((resolve, reject) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const win = window as any;
    if (typeof win.initSqlJs === 'function') {
      win
        .initSqlJs({
          locateFile: (f: string) =>
            `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${f}`,
        })
        .then(resolve)
        .catch(reject);
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.js';
    s.onload = () => {
      win
        .initSqlJs({
          locateFile: (f: string) =>
            `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${f}`,
        })
        .then(resolve)
        .catch((err: unknown) => {
          sqlPromise = null;
          reject(err);
        });
    };
    s.onerror = () => {
      sqlPromise = null;
      reject(new Error('SQLite 엔진을 불러올 수 없습니다(네트워크 확인). JSON 파일을 이용해 주세요.'));
    };
    document.head.appendChild(s);
  });
  return sqlPromise;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function tableCols(db: any, t: string): string[] {
  const r = db.exec(`pragma table_info("${String(t).replace(/"/g, '""')}")`);
  return r[0] ? r[0].values.map((v: unknown[]) => String(v[1])) : [];
}

interface TableCandidate {
  kind: 'bible' | 'lexicon';
  cols: string[];
  b?: number;
  c?: number;
  v?: number;
  tcol?: number;
  code?: number;
  text?: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function classifyTable(db: any, t: string, want: 'bible' | 'lexicon'): TableCandidate | null {
  const tq = `"${String(t).replace(/"/g, '""')}"`;
  const cols = tableCols(db, t);
  let sample;
  try {
    sample = db.exec(`select * from ${tq} limit 40`)[0];
  } catch {
    return null;
  }
  if (!sample || !sample.values.length || !cols.length) return null;

  const rows: unknown[][] = sample.values;
  const n = cols.length;
  const isInt = (c: number) =>
    rows.every(
      (r) =>
        r[c] == null ||
        (typeof r[c] === 'number' && Number.isFinite(r[c])) ||
        /^[+-]?\d+$/.test(String(r[c]).trim())
    );
  const avgLen = (c: number) =>
    rows.reduce((a, r) => a + String(r[c] == null ? '' : r[c]).length, 0) / rows.length;
  const longest = (arr: number[]) =>
    arr.reduce((a, cc) => (avgLen(cc) > avgLen(a) ? cc : a), arr[0]);

  const ints: number[] = [];
  const texts: number[] = [];
  for (let c = 0; c < n; c++) (isInt(c) ? ints : texts).push(c);

  const cands: TableCandidate[] = [];
  if (ints.length >= 3 && texts.length >= 1) {
    const ln = (c: number) => String(cols[c] || '').toLowerCase();
    const isAux = (c: number) => /(^|_)(id|seq|idx|index|num|number|order|ord|no)(_|$)/.test(ln(c));
    const findName = (keys: string[]) =>
      ints.find((c) => !isAux(c) && keys.some((k) => ln(c).includes(k)));
    const nb = findName(['book']);
    const nc = findName(['chap']);
    const nv = findName(['verse', 'vers']);
    let tri: number[];
    if (nb != null && nc != null && nv != null && new Set([nb, nc, nv]).size === 3) {
      tri = [nb, nc, nv];
    } else {
      const dense = (c: number) =>
        rows.length >= 4 && rows.every((r, i) => Number(r[c]) === i + 1);
      tri = ints.slice(-3);
      if (ints.length > 3 && !dense(ints[0]) && dense(ints[ints.length - 1])) {
        tri = ints.slice(0, 3);
      }
    }
    cands.push({
      kind: 'bible',
      cols,
      b: tri[0],
      c: tri[1],
      v: tri[2],
      tcol: longest(texts),
    });
  }

  const strongHit = (cc: number) =>
    rows.filter((r) => /^[A-Za-z]{1,3}\d+$/.test(String(r[cc]).trim())).length;
  const hits = texts.map((cc) => [cc, strongHit(cc)] as [number, number]).sort((a, b) => b[1] - a[1]);
  const sc = hits.length && hits[0][1] > rows.length / 2 ? hits[0][0] : null;

  if (sc != null && texts.some((cc) => cc !== sc)) {
    cands.push({
      kind: 'lexicon',
      cols,
      code: sc,
      text: longest(texts.filter((cc) => cc !== sc)),
    });
  } else if (ints.length === 0 && texts.length >= 2) {
    const textCol = longest(texts);
    const rest = texts.filter((cc) => cc !== textCol);
    cands.push({
      kind: 'lexicon',
      cols,
      code: rest.reduce((a, cc) => (avgLen(cc) < avgLen(a) ? cc : a), rest[0]),
      text: textCol,
    });
  } else if (ints.length >= 1 && texts.length >= 1) {
    cands.push({ kind: 'lexicon', cols, code: ints[0], text: longest(texts) });
  }

  return cands.find((c) => c.kind === want) || cands[0] || null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function readAny(db: any, want: 'bible' | 'lexicon') {
  const master = db.exec(
    "select name from sqlite_master where type='table' and name not like 'sqlite_%'"
  )[0];
  const tnames: string[] = master ? master.values.map((v: unknown[]) => String(v[0])) : [];
  let fallback: { t: string; k: TableCandidate } | null = null;
  for (const t of tnames) {
    const k = classifyTable(db, t, want);
    if (!k) continue;
    if (k.kind === want) return { t, k };
    if (!fallback) fallback = { t, k };
  }
  return fallback;
}

export interface ImportedDataResult {
  name: string;
  kind: PaneKind;
  table: string;
  rows: number;
  bibleEntry?: BibleDatabaseEntry;
  lexiconMap?: Record<string, string>;
  firstPos?: { b: number; c: number; v: number };
}

export async function importBibleDataFile(file: File): Promise<ImportedDataResult> {
  const base = file.name.replace(/\.[^.]+$/, '');
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());

  if (ext === 'json') {
    const j = JSON.parse(new TextDecoder().decode(buf));
    if (j.bible) {
      const rows: Record<number, Record<number, Record<number, string>>> = {};
      let n = 0;
      (j.bible as [number, number, number, string][]).forEach(([b, c, v, t]) => {
        rows[b] = rows[b] || {};
        rows[b][c] = rows[b][c] || {};
        rows[b][c][v] = t;
        n++;
      });
      const entryExt = j.ext || 'bdb';
      return {
        name: base,
        kind: EXT_KIND[entryExt] || '성경역본',
        table: 'bible',
        rows: n,
        bibleEntry: { ext: entryExt, rows },
      };
    }
    if (j.lexicon) {
      return {
        name: base,
        kind: '원어사전',
        table: 'lexicon',
        rows: Object.keys(j.lexicon).length,
        lexiconMap: j.lexicon,
      };
    }
    throw new Error(`${file.name}: 지원되는 JSON 데이터 형식이 아닙니다.`);
  }

  const WANT: Record<string, 'bible' | 'lexicon'> = {
    bdb: 'bible',
    cdb: 'bible',
    sdb: 'bible',
    dct: 'lexicon',
    db: 'bible',
    sqlite: 'bible',
  };
  if (!WANT[ext]) {
    throw new Error(`${file.name}: 지원하지 않는 파일 형식입니다(.${ext})`);
  }

  const magic = buf.length < 16 ? '' : String.fromCharCode(...Array.from(buf.subarray(0, 15)));
  if (magic !== 'SQLite format 3') {
    throw new Error(`${file.name}: SQLite 형식 파일이 아닙니다.`);
  }

  const SQL = await loadSqlJs();
  const db = new SQL.Database(buf);

  try {
    const got = readAny(db, WANT[ext]);
    if (!got) throw new Error(`${file.name}: 읽을 수 있는 테이블이 없습니다.`);
    const k = got.k;
    const q = (s: string) => `"${String(s).replace(/"/g, '""')}"`;
    const N = (x: unknown) => (x == null ? 0 : Number(x) || 0);

    if (k.kind === 'bible' && k.b != null && k.c != null && k.v != null && k.tcol != null) {
      const r = db.exec(
        `select ${q(k.cols[k.b])}, ${q(k.cols[k.c])}, ${q(k.cols[k.v])}, ${q(k.cols[k.tcol])} from ${q(got.t)}`
      );
      let rows: Record<number, Record<number, Record<number, string>>> = {};
      let n = 0;
      (r[0] ? r[0].values : []).forEach((row: unknown[]) => {
        const b = N(row[0]);
        const c = N(row[1]);
        const v = N(row[2]);
        const t = String(row[3] == null ? '' : row[3]);
        rows[b] = rows[b] || {};
        rows[b][c] = rows[b][c] || {};
        rows[b][c][v] = t;
        n++;
      });

      let hasZero = false;
      outer: for (const b in rows) {
        for (const c in rows[b]) {
          for (const v in rows[b][c]) {
            if (+b === 0 || +c === 0 || +v === 0) {
              hasZero = true;
              break outer;
            }
          }
        }
      }

      if (!hasZero && n) {
        const nr: Record<number, Record<number, Record<number, string>>> = {};
        for (const b in rows) {
          const nb = +b - 1;
          nr[nb] = {};
          for (const c in rows[b]) {
            const nc = +c - 1;
            nr[nb][nc] = {};
            for (const v in rows[b][c]) {
              nr[nb][nc][+v - 1] = rows[b][c][v];
            }
          }
        }
        rows = nr;
      }

      if (!n) throw new Error(`${file.name}: 테이블 ${got.t}에 행이 없습니다.`);

      const firstB = Number(Object.keys(rows)[0]);
      let firstPos: { b: number; c: number; v: number } | undefined;
      if (!isNaN(firstB) && rows[firstB]) {
        const firstC = Number(Object.keys(rows[firstB])[0]);
        const firstV = rows[firstB][firstC] ? Number(Object.keys(rows[firstB][firstC])[0]) : 0;
        firstPos = { b: firstB, c: firstC || 0, v: firstV || 0 };
      }

      return {
        name: base,
        kind: EXT_KIND[ext] || '성경역본',
        table: got.t,
        rows: n,
        bibleEntry: { ext: ext === 'db' || ext === 'sqlite' ? 'bdb' : ext, rows },
        firstPos,
      };
    }

    if (k.kind === 'lexicon' && k.code != null && k.text != null) {
      const r = db.exec(`select ${q(k.cols[k.code])}, ${q(k.cols[k.text])} from ${q(got.t)}`);
      const m: Record<string, string> = {};
      (r[0] ? r[0].values : []).forEach((pr: unknown[]) => {
        if (pr[0] != null) {
          m[String(pr[0]).trim().toUpperCase()] = String(pr[1] == null ? '' : pr[1]);
        }
      });
      if (!Object.keys(m).length) throw new Error(`${file.name}: 테이블 ${got.t}에 행이 없습니다.`);
      return {
        name: base,
        kind: '원어사전',
        table: got.t,
        rows: Object.keys(m).length,
        lexiconMap: m,
      };
    }

    throw new Error(`${file.name}: 지원되는 성경·주석·사전 구조를 판별할 수 없습니다.`);
  } finally {
    db.close();
  }
}
