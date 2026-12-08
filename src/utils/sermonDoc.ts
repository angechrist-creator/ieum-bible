import { Bibleinfo, getChapterRows, getStoreNames, HIDE_NAMES } from '../data/bibleInfo';
import type { DataStoreState, SermonItem } from '../types/bible';

export function buildSermonDocText(it: SermonItem, store: DataStoreState): string {
  const ref = `${it.book} ${it.ch}:${it.vs}${it.ve && it.ve !== it.vs ? `-${it.ve}` : ''}`;
  const lines = [
    it.title || '제목 없는 설교',
    '',
    `날짜: ${it.date || '-'}    주제: ${it.subject || '-'}`,
    `본문: ${ref}`,
    '',
  ];

  const defaultVer = getStoreNames(store, '성경역본').find((n) => !HIDE_NAMES.includes(n));
  if (defaultVer) {
    const bookIdx = Bibleinfo.getBookNumberByFull(it.book);
    const chapIdx = Math.max(0, (Number(it.ch) || 1) - 1);
    const vsNum = Number(it.vs) || 1;
    const veNum = it.ve ? Number(it.ve) : vsNum;
    const lo = Math.min(vsNum, veNum);
    const hi = Math.max(vsNum, veNum);
    const chRows = bookIdx >= 0 ? getChapterRows(store, defaultVer, bookIdx, chapIdx) : null;

    if (chRows) {
      const versesOut: string[] = [];
      for (let v = lo; v <= hi; v++) {
        const txt = chRows[v - 1];
        if (txt) versesOut.push(`${v}. ${txt.replace(/<[^>]+>/g, '')}`);
      }
      if (versesOut.length) {
        lines.push(`[${ref}]`);
        lines.push(...versesOut);
        lines.push('');
      } else {
        lines.push('(선택한 장·절 범위의 본문 데이터를 찾지 못했습니다)');
      }
    } else {
      lines.push('(등록된 성경 데이터에 해당 장이 없습니다 — 데이터 등록 후 자동 삽입됩니다)');
    }
  }

  lines.push('─ 여기서부터 설교문을 쓰세요 ─');
  lines.push('');
  return lines.join('\n');
}
