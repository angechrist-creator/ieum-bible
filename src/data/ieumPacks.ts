import type { IeumAsset, IeumPack } from '../types/bible';

function escInline(s: string): string {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function packNorm(d: any): any {
  if (!d || typeof d !== 'object' || !Array.isArray(d.assets)) return d;
  const CONF_MAP: Record<string, string> = {
    text: '본문',
    interpretation: '해석',
    location: '지리',
  };

  function confOf(c: any): Record<string, string> {
    const o: Record<string, string> = {};
    let has = false;
    for (const k of ['text', 'interpretation', 'location']) {
      if (c && c[k] != null) {
        o[CONF_MAP[k]] = String(c[k]);
        has = true;
      }
    }
    return has ? o : { 본문: 'D' };
  }

  function refsOf(r: any): string {
    return Array.isArray(r) ? r.join(' · ') : String(r || '');
  }

  function srcOf(s: any): string {
    return Array.isArray(s)
      ? s.map((x: any) => (x && x.label) || x).join(' · ')
      : String(s || '');
  }

  const assets: Record<string, IeumAsset> = {};

  d.assets.forEach((a: any) => {
    if (!a || !a.id) return;
    const n: IeumAsset = {
      type: a.category || a.type || '본문 이해',
      title: a.title || '',
      conf: confOf(a.confidence),
      refs: refsOf(a.refs),
      src: srcOf(a.sources),
    };

    if (a.type === 'chart') {
      n.chart = true;
      n.head = a.columns || [];
      n.rows = (a.rows || []).map((r: any) => {
        if (Array.isArray(r)) return r.map(String);
        return (n.head || []).map((_, i) => String(Object.values(r)[i] ?? ''));
      });
    } else if (a.type === 'line') {
      const o = a.orig || {};
      n.line = o.text || '';
      n.translit = o.translit || '';
      n.words = [[o.text || '', o.translit || '', o.gloss || '', a.explanation || '']];
    } else if (a.type === 'chips') {
      n.body =
        '<ul style="margin:6px 0 0;padding-left:18px">' +
        (a.chips || [])
          .map(
            (c: any) =>
              `<li><b>${escInline(c.label || '')}</b> — ${escInline(c.note || '')}</li>`
          )
          .join('') +
        '</ul>';
    } else if (a.type === 'symbols') {
      n.body =
        `<b>${escInline(a.label || '')}</b> — 신규 심볼(선화 아이콘) 제안입니다.` +
        (a.svg_proposal && a.svg_proposal.note ? ' ' + escInline(a.svg_proposal.note) : '');
    } else if (a.type === 'map') {
      n.chart = true;
      n.map = true;
      n.head = ['순서', '장소', '근거 구절', '비고'];
      const st = Array.isArray(a.stops)
        ? a.stops
        : a.stops && typeof a.stops === 'object'
          ? Object.keys(a.stops).map((k) => {
              const s = a.stops[k];
              return s && typeof s === 'object' ? s : { name: s };
            })
          : [];
      n.rows = st.map((s: any, i: number) => {
        if (Array.isArray(s)) return s.map((c: any) => String(c == null ? '' : c));
        const rf = s.reference || s.ref || s.verses || '';
        return [
          String(s.sequence || s.order || i + 1),
          String(s.name || s.place || s.title || s.place_id || ''),
          String(Array.isArray(rf) ? rf.join(', ') : rf),
          String(s.note || s.remark || s.desc || ''),
        ];
      });
    } else {
      n.body = a.body || a.explanation || '';
    }

    assets[a.id] = n;
  });

  if (d.verse_links && Array.isArray(d.verse_links) && d.units && !Array.isArray(d.units)) {
    const entMap: Record<string, any> = {};
    (d.entities || []).forEach((e: any) => {
      if (e && e.id) entMap[e.id] = e;
    });

    const entCard = (e: any): IeumAsset => {
      const t = e.type === 'person' ? '인물' : e.type === 'place' ? '지명' : '배경';
      const o = e.orig || {};
      const orig = o.hebrew || o.greek || '';
      return {
        type: t,
        title: e.name || '',
        conf: confOf(e.confidence),
        refs: refsOf(e.refs),
        src: '',
        body:
          (orig ? `<p style="font-size:1.3em;margin:0 0 6px">${escInline(orig)}</p>` : '') +
          escInline(e.note || ''),
      };
    };

    const verseRefs: Record<number, string[]> = {};
    d.verse_links.forEach((L: any) => {
      if (!L || !Array.isArray(L.verses)) return;
      L.verses.forEach((vid: string) => {
        const vn = parseInt(String(vid).split('.').pop() || '', 10);
        if (isNaN(vn)) return;
        const slot = (verseRefs[vn] = verseRefs[vn] || []);
        (L.asset_ids || []).forEach((id: string) => {
          if (!slot.includes(id)) slot.push(id);
        });
        (L.entity_ids || []).forEach((eid: string) => {
          const e = entMap[eid];
          if (!e) return;
          const aid = 'ENT.' + eid;
          if (!assets[aid]) assets[aid] = entCard(e);
          if (!slot.includes(aid)) slot.push(aid);
        });
      });
    });

    Object.keys(d.units)
      .map(Number)
      .sort((a, b) => a - b)
      .forEach((k, i, arr) => {
        const end = i + 1 < arr.length ? arr[i + 1] : 9999;
        const u = d.units[String(k)];
        if (!Array.isArray(u)) return;
        const ids: string[] = (u[1] = Array.isArray(u[1]) ? u[1] : []);
        for (let v = k; v <= end; v++) {
          (verseRefs[v] || []).forEach((id) => {
            if (!ids.includes(id)) ids.push(id);
          });
        }
      });
  }

  Object.keys(assets).forEach((k2) => {
    const a: any = assets[k2];
    if (a && a.type && !/[가-힣]/.test(String(a.type))) {
      a.type = a.category || '본문 이해';
      if (a.body == null) a.body = a.text || a.content || a.note || '';
    }
  });

  return { ...d, assets };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const G12_MAP_SVG = `<svg viewBox="0 0 940 600" role="img" aria-label="아브라함의 거류 지역과 이동 경로 지도" style="font-family:Pretendard,'Noto Sans KR',sans-serif">
  <rect width="940" height="600" fill="#EDE7D5"/>
  <path d="M-10 0 L292 0 C 300 70 292 140 275 205 C 258 258 225 300 200 346 C 190 366 175 372 150 374 L -10 377 Z" fill="#CFDDE9"/>
  <path d="M940 360 C 905 375 885 400 878 428 C 874 452 888 470 910 486 C 925 496 935 505 940 510 Z" fill="#CFDDE9"/>
  <path d="M88 600 C 98 530 106 490 126 452 L 146 460 C 130 495 124 540 120 600 Z" fill="#CFDDE9"/>
  <path d="M196 600 C 205 560 215 510 238 470 L 254 478 C 236 515 228 560 224 600 Z" fill="#CFDDE9"/>
  <path d="M28 374 L46 448 L117 370 Z" fill="#E6E0C6"/>
  <path d="M421 0 C 430 60 445 100 459 139 C 490 210 540 230 600 262 C 660 292 720 310 770 350 C 830 372 870 385 889 398" fill="none" stroke="#9DBDD3" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M640 0 C 645 40 655 80 660 115 C 668 165 690 200 715 245 C 745 300 800 340 860 380 C 872 388 878 394 882 399" fill="none" stroke="#9DBDD3" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M44 600 C 42 540 44 490 46 448" fill="none" stroke="#9DBDD3" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M46 448 C 60 420 85 392 112 374" fill="none" stroke="#9DBDD3" stroke-width="3" stroke-linecap="round"/>
  <path d="M46 448 C 38 420 32 396 28 374" fill="none" stroke="#9DBDD3" stroke-width="3" stroke-linecap="round"/>
  <path d="M285 314 C 283 340 282 362 283 386" fill="none" stroke="#9DBDD3" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="285" cy="308" rx="4" ry="8" fill="#CFDDE9"/>
  <ellipse cx="283" cy="404" rx="8" ry="18" fill="#CFDDE9"/>
  <text x="330" y="332" font-size="13" letter-spacing="4" fill="#A9A18D" font-weight="600">가 나 안</text>
  <text x="520" y="115" font-size="13" letter-spacing="3" fill="#A9A18D" font-weight="600">아 람 나 하 라 임</text>
  <text x="62" y="548" font-size="13" letter-spacing="4" fill="#A9A18D" font-weight="600">애 굽</text>
  <text x="320" y="520" font-size="11" letter-spacing="3" fill="#B3AB99" font-weight="600">아라비아</text>
  <text x="450" y="84" font-size="10.5" fill="#8FA6BC">유프라테스 강</text>
  <text x="676" y="154" font-size="10.5" fill="#8FA6BC">티그리스 강</text>
  <text x="262" y="540" font-size="10.5" fill="#8FA6BC">홍해</text>
  <defs><marker id="arw" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#B87555"/></marker></defs>
  <path d="M819 394 C 730 320 630 225 545 175 C 512 156 486 140 466 131" fill="none" stroke="#B87555" stroke-width="3" marker-end="url(#arw)"/>
  <path d="M449 136 C 420 170 390 210 350 250 C 325 276 298 306 276 326" fill="none" stroke="#B87555" stroke-width="3" marker-end="url(#arw)"/>
  <path d="M266 326 C 263 336 261 342 260 346" fill="none" stroke="#B87555" stroke-width="2.6" marker-end="url(#arw)"/>
  <path d="M267 354 C 271 360 268 366 259 372" fill="none" stroke="#B87555" stroke-width="2.6" marker-end="url(#arw)"/>
  <path d="M249 357 C 205 370 160 390 122 400 C 97 409 76 411 61 409" fill="none" stroke="#B87555" stroke-width="2.4" stroke-dasharray="8 7" marker-end="url(#arw)"/>
  <path d="M50 426 C 100 458 170 464 215 448 C 243 438 252 404 255 363" fill="none" stroke="#B87555" stroke-width="2.2" stroke-dasharray="2 7" stroke-linecap="round" opacity=".8" marker-end="url(#arw)"/>
  <text x="300" y="436" font-size="12" fill="#6E695C" font-weight="600">네게브(남방)</text>
  <g font-size="13.5" font-weight="700" fill="#263746">
    <circle cx="819" cy="394" r="7" fill="#263746"/><circle cx="819" cy="394" r="2.6" fill="#F5F2EA"/>
    <text x="837" y="390">우르</text><text x="837" y="406" font-size="10.5" fill="#6E695C" font-weight="500">갈대아의 우르</text>
    <circle cx="459" cy="122" r="7" fill="#263746"/><circle cx="459" cy="122" r="2.6" fill="#F5F2EA"/>
    <text x="477" y="118">하란</text>
    <circle cx="266" cy="326" r="7" fill="#263746"/><circle cx="266" cy="326" r="2.6" fill="#F5F2EA"/>
    <text x="284" y="331">세겜</text>
    <circle cx="260" cy="352" r="7" fill="#263746"/><circle cx="260" cy="352" r="2.6" fill="#F5F2EA"/>
    <text x="278" y="357">벧엘</text>
    <circle cx="254" cy="378" r="7" fill="#263746"/><circle cx="254" cy="378" r="2.6" fill="#F5F2EA"/>
    <text x="242" y="394" text-anchor="end">헤브론</text>
    <circle cx="51" cy="407" r="7" fill="#263746"/><circle cx="51" cy="407" r="2.6" fill="#F5F2EA"/>
    <text x="69" y="400">애굽 거류지</text>
    <circle cx="51" cy="407" r="14" fill="none" stroke="#A9A18D" stroke-width="1.6" stroke-dasharray="4 4"/>
    <text x="69" y="415" font-size="10.5" fill="#6E695C" font-weight="500">거류지명 미기록</text>
  </g>
  <g font-family="Inter,sans-serif" font-size="11" font-weight="700">
    <g><circle cx="803" cy="382" r="9" fill="#F5F2EA" stroke="#B87555" stroke-width="1.6"/><text x="800" y="386" fill="#B87555">1</text></g>
    <g><circle cx="443" cy="110" r="9" fill="#F5F2EA" stroke="#B87555" stroke-width="1.6"/><text x="440" y="114" fill="#B87555">2</text></g>
    <g><circle cx="250" cy="314" r="9" fill="#F5F2EA" stroke="#B87555" stroke-width="1.6"/><text x="247" y="318" fill="#B87555">3</text></g>
    <g><circle cx="236" cy="352" r="9" fill="#F5F2EA" stroke="#B87555" stroke-width="1.6"/><text x="233" y="356" fill="#B87555">4</text></g>
    <g><circle cx="35" cy="395" r="9" fill="#F5F2EA" stroke="#B87555" stroke-width="1.6"/><text x="32" y="399" fill="#B87555">5</text></g>
    <g><circle cx="294" cy="374" r="9" fill="#F5F2EA" stroke="#B87555" stroke-width="1.6"/><text x="291" y="378" fill="#B87555">6</text></g>
  </g>
  <g font-size="11.5" fill="#41474E">
    <rect x="400" y="470" width="340" height="126" rx="10" fill="#F7F3E8" stroke="#E3DDCD"/>
    <circle cx="422" cy="492" r="5.5" fill="#263746"/><text x="436" y="496">본문에 기록된 주요 거류지</text>
    <path d="M414 514 h22" stroke="#B87555" stroke-width="3"/><text x="444" y="518">본문에 기록된 이동 (경로 세부는 추정)</text>
    <path d="M414 536 h22" stroke="#B87555" stroke-width="2.4" stroke-dasharray="7 6"/><text x="444" y="540">추정 이동 경로 / 귀환 경로</text>
    <circle cx="422" cy="558" r="6" fill="none" stroke="#A9A18D" stroke-width="1.6" stroke-dasharray="4 4"/><text x="436" y="562">위치 불확실 (거류지·후보지)</text>
    <path d="M414 580 h22" stroke="#A9A18D" stroke-width="1.3" stroke-dasharray="2 4"/><text x="444" y="584">세겜~헤브론 밀집 구간은 확대도로 표시</text>
  </g>
  <defs><clipPath id="insetClip"><circle cx="130" cy="150" r="110"/></clipPath></defs>
  <path d="M258 346 C 232 312 212 278 194 248" fill="none" stroke="#A9A18D" stroke-width="1.3" stroke-dasharray="2 4"/>
  <circle cx="130" cy="150" r="111" fill="#F1EBDA" stroke="#E3DDCD" stroke-width="1.5"/>
  <g clip-path="url(#insetClip)">
    <ellipse cx="184" cy="226" rx="5" ry="12" fill="#CFDDE9"/>
    <text x="176" y="230" font-size="10" fill="#8FA6BC" text-anchor="end">사해</text>
    <path d="M145 82 C 139 102 134 122 130 140" fill="none" stroke="#B87555" stroke-width="2.6" marker-end="url(#arw)"/>
    <path d="M128 161 C 122 186 118 208 116 218" fill="none" stroke="#B87555" stroke-width="2.6" marker-end="url(#arw)"/>
    <g font-size="12.5" font-weight="700" fill="#263746">
      <circle cx="148" cy="72" r="6.5" fill="#263746"/><circle cx="148" cy="72" r="2.4" fill="#F5F2EA"/>
      <text x="160" y="68">세겜</text><text x="160" y="83" font-size="9.5" fill="#6E695C" font-weight="500">모레 상수목</text>
      <circle cx="130" cy="150" r="6.5" fill="#263746"/><circle cx="130" cy="150" r="2.4" fill="#F5F2EA"/>
      <text x="143" y="146">벧엘</text><text x="143" y="161" font-size="9.5" fill="#6E695C" font-weight="500">아이 서편</text>
      <circle cx="118" cy="230" r="6.5" fill="#263746"/><circle cx="118" cy="230" r="2.4" fill="#F5F2EA"/>
      <text x="106" y="226" text-anchor="end">헤브론</text><text x="106" y="241" font-size="9.5" fill="#6E695C" font-weight="500" text-anchor="end">마므레</text>
    </g>
    <g font-family="Inter,sans-serif" font-size="11" font-weight="700">
      <g><circle cx="128" cy="58" r="9" fill="#F5F2EA" stroke="#B87555" stroke-width="1.6"/><text x="125" y="62" fill="#B87555">3</text></g>
      <g><circle cx="110" cy="150" r="9" fill="#F5F2EA" stroke="#B87555" stroke-width="1.6"/><text x="107" y="154" fill="#B87555">4</text></g>
      <g><circle cx="118" cy="254" r="9" fill="#F5F2EA" stroke="#B87555" stroke-width="1.6"/><text x="115" y="258" fill="#B87555">6</text></g>
    </g>
  </g>
  <text x="130" y="285" font-size="11" fill="#6E695C" font-weight="600" text-anchor="middle">중부 산지 확대도</text>
  <text x="130" y="301" font-size="10" fill="#8B8577" text-anchor="middle">벧엘↔애굽 왕복 후 헤브론으로 이주</text>
</svg>`;

const G12_MAP_ASSET: IeumAsset = {
  type: '지도·경로',
  title: '아브라함의 거류 지역과 이동 경로',
  conf: { 본문: 'A', 지리: 'B' },
  note: "좌표는 개략적 상대 위치이며, 거리·시간은 본문에 기록이 없어 표시하지 않습니다('기록 없음' 원칙). 실선=본문에 기록된 이동, 점선=추정 경로, 점선 원=위치 불확실. 근거: 창 11:31-32 · 12:4-9 · 12:10 · 13:1-3",
  refs: '창 11:31~13:18',
  src: '자체 제작 SVG 지도',
  svg: G12_MAP_SVG,
};

export const BUILTIN_PACKS: Record<string, IeumPack> = {
  'GEN.1': {
    pack_id: 'PACK.GEN.001',
    book_id: 'GEN',
    chapter: 1,
    units: {
      '1': ['태초 — 창조 이전의 상태', ['BG0', 'ORIG1', 'ORIG2', 'ENTS'], null],
      '2': ['태초 — 창조 이전의 상태', ['BG0', 'ORIG1', 'ORIG2', 'ENTS'], null],
      '3': ['첫째 날 — 빛', ['BG1', 'SYM1', 'CHART'], 0],
      '4': ['첫째 날 — 빛', ['BG1', 'SYM1', 'CHART'], 0],
      '5': ['첫째 날 — 빛', ['BG1', 'SYM1', 'CHART'], 0],
      '6': ['둘째 날 — 창공', ['BG2', 'SYM2', 'CHART'], 1],
      '7': ['둘째 날 — 창공', ['BG2', 'SYM2', 'CHART'], 1],
      '8': ['둘째 날 — 창공', ['BG2', 'SYM2', 'CHART'], 1],
      '9': ['셋째 날 — 마른 땅과 식물', ['BG3', 'SYM3', 'CHART'], 2],
      '10': ['셋째 날 — 마른 땅과 식물', ['BG3', 'SYM3', 'CHART'], 2],
      '11': ['셋째 날 — 마른 땅과 식물', ['BG3', 'SYM3', 'CHART'], 2],
      '12': ['셋째 날 — 마른 땅과 식물', ['BG3', 'SYM3', 'CHART'], 2],
      '13': ['셋째 날 — 마른 땅과 식물', ['BG3', 'SYM3', 'CHART'], 2],
      '14': ['넷째 날 — 해·달·별', ['BG4', 'SYM4', 'CHART'], 0],
      '15': ['넷째 날 — 해·달·별', ['BG4', 'SYM4', 'CHART'], 0],
      '16': ['넷째 날 — 해·달·별', ['BG4', 'SYM4', 'CHART'], 0],
      '17': ['넷째 날 — 해·달·별', ['BG4', 'SYM4', 'CHART'], 0],
      '18': ['넷째 날 — 해·달·별', ['BG4', 'SYM4', 'CHART'], 0],
      '19': ['넷째 날 — 해·달·별', ['BG4', 'SYM4', 'CHART'], 0],
      '20': ['다섯째 날 — 물고기와 새', ['BG5', 'SYM5', 'CHART'], 1],
      '21': ['다섯째 날 — 물고기와 새', ['BG5', 'SYM5', 'CHART'], 1],
      '22': ['다섯째 날 — 물고기와 새', ['BG5', 'SYM5', 'CHART'], 1],
      '23': ['다섯째 날 — 물고기와 새', ['BG5', 'SYM5', 'CHART'], 1],
      '24': ['여섯째 날 — 짐승과 사람', ['BG6', 'SYM6', 'ORIG26', 'CHART'], 2],
      '25': ['여섯째 날 — 짐승과 사람', ['BG6', 'SYM6', 'ORIG26', 'CHART'], 2],
      '26': ['여섯째 날 — 짐승과 사람', ['BG6', 'SYM6', 'ORIG26', 'CHART'], 2],
      '27': ['여섯째 날 — 짐승과 사람', ['BG6', 'SYM6', 'ORIG26', 'CHART'], 2],
      '28': ['여섯째 날 — 짐승과 사람', ['BG6', 'SYM6', 'ORIG26', 'CHART'], 2],
      '29': ['여섯째 날 — 짐승과 사람', ['BG6', 'SYM6', 'ORIG26', 'CHART'], 2],
      '30': ['여섯째 날 — 짐승과 사람', ['BG6', 'SYM6', 'ORIG26', 'CHART'], 2],
      '31': ['여섯째 날 — 짐승과 사람', ['BG6', 'SYM6', 'ORIG26', 'CHART'], 2],
    },
    assets: {
      BG0: {
        type: '본문 이해',
        title: '창조 이전의 상태 — 혼돈, 공허, 어둠, 깊은 물',
        conf: { 본문: 'A', 역사: 'A', 해석: 'B' },
        body: "1:1-2는 1절이 전체 창조의 요약문이고 2절부터 첫째 날이 시작된다는 '제목-본문 구조'로 읽을 수 있으며, 1절을 별개의 무로부터의 창조로 보는 견해도 병존합니다. '깊음'(테홈)을 신격화하지 않고 피조물로만 다룬 점이 본문 신학의 핵심 관찰입니다.",
        interp: '개혁주의·장로교 전통은 1:1을 무로부터의 창조(creatio ex nihilo)로 읽는 경향이 강하며, 문학 구조 해석과 배치되지 않습니다.',
        refs: '창 1:1-2',
        src: '이음성경 지식 팩',
      },
      BG1: {
        type: '본문 이해',
        title: '첫째 날 — 말씀으로 시작되는 창조',
        conf: { 본문: 'A', 해석: 'B' },
        body: "'하나님이 이르시되 ~ 하시니'의 명령 문형은 1장에서 10회 반복되어 말씀으로 창조됨을 강조합니다. 해가 4일째 만들어지므로 첫째 날의 빛은 광명체와 구분되며, 4일째의 해·달은 그 빛의 '발광체'로 묘사됩니다. '저녁이 되고 아침이 되니'의 하루 단위는 유대 전통의 하루 기산(저녁부터)과 상통합니다.",
        refs: '창 1:3-5',
        src: '이음성경 지식 팩',
      },
      BG2: {
        type: '본문 이해',
        title: '둘째 날 — 창공으로 물을 나누다',
        conf: { 본문: 'A', 해석: 'B' },
        body: "'창공'(라키아)은 '펼친 것'의 어감으로, 물 위아래를 가르는 공간입니다. 고대 세계관의 하늘 돔 배경에서 읽는 역사적 독해와, 본문의 핵심 기능(거처의 구분)에 집중하는 독해가 병존합니다. 여섯 날 중 '좋았더라'는 평가가 없는 유일한 날이라는 관찰이 있습니다.",
        refs: '창 1:6-8',
        src: '이음성경 지식 팩',
      },
      BG3: {
        type: '본문 이해',
        title: '셋째 날 — 마른 땅과 식물',
        conf: { 본문: 'A', 해석: 'B' },
        body: "물이 한 곳으로 모이며 마른 땅이 드러나고(9-10절), 땅이 식물을 낳습니다(11-13절). '종류대로'(미노)는 1장에서 10회 반복되는 표현으로 피조물의 질서와 경계를 나타냅니다. 셋째 날은 구분과 생명이 함께 나타나는 이중 구조입니다.",
        refs: '창 1:9-13',
        src: '이음성경 지식 팩',
      },
      BG4: {
        type: '본문 이해',
        title: '넷째 날 — 광명체는 피조물이다',
        conf: { 본문: 'A', 해석: 'B' },
        body: "광명체는 창조의 목적 기능(표징과 절기, 날과 세월)으로 소개되며, 고유 이름 없이 '큰 광명체, 작은 광명체, 별들'로 불립니다. 이는 당시 주변 문명에서 신격화되던 태양·달을 피조물로 규정하는 본문의 의도적 표현이라는 관찰이 있습니다.",
        refs: '창 1:14-19',
        src: '이음성경 지식 팩',
      },
      BG5: {
        type: '본문 이해',
        title: "다섯째 날 — 첫 축복, '생육하고 번성하라'",
        conf: { 본문: 'A', 해석: 'B' },
        body: "물의 생물과 새가 만들어지고 '생육하고 번성하라'는 첫 축복(바라크)이 주어집니다(22절). '번성'(샤라츠)은 1장의 주요 동사로, 생명의 풍성함이 하나님의 축복이라는 구조를 이룹니다.",
        refs: '창 1:20-23',
        src: '이음성경 지식 팩',
      },
      BG6: {
        type: '본문 이해',
        title: '여섯째 날 — 하나님의 형상으로 지어진 사람',
        conf: { 본문: 'A', 해석: 'C' },
        body: "사람은 '우리의 형상(첼렘)대로' 창조되고 남자와 여자로 지어졌으며(26-27절), '다스림'(라다, 28절)의 위탁을 받습니다. 복수 화법('우리의')의 의미에는 왕정 화법, 천상 회의와의 상의, 삼위일체적 암시 등 견해가 병존합니다(해석 C). 26-27절에서 창조 동사가 집중되어 창조의 정점을 이루고, 31절 '심히 좋았더라'가 창조 전체의 마지막 평가입니다.",
        refs: '창 1:24-31',
        src: '이음성경 지식 팩',
      },
      ORIG1: {
        type: '원어·신학',
        title: '창세기 1:1 히브리어',
        conf: { 본문: 'A', 해석: 'B' },
        line: 'בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ',
        translit: '베레쉬트 바라 엘로힘 에트 하샤마임 베에트 하아레츠',
        words: [
          ['בְּרֵאשִׁית', '베레쉬트', '태초에', "구성어미 해석에 따라 '하나님이 창조하시기 시작하실 때'로 읽는 견해도 있음"],
          ['בָּרָא', '바라', '창조하시니라', '성경에서 주어가 항상 하나님인 창조 동사'],
          ['אֱלֹהִים', '엘로힘', '하나님', '복수형 형태 + 단수 동사(위엄과 유일성의 결합)'],
        ],
        refs: '창 1:1',
        src: 'MASORETIC TEXT',
      },
      ORIG2: {
        type: '원어·신학',
        title: '창세기 1:2 히브리어 — 하나님의 영',
        conf: { 본문: 'A', 해석: 'B' },
        line: 'וְרוּחַ אֱלֹהִים מְרַחֶפֶת עַל־פְּנֵי הַמָּיִם',
        translit: '베루아흐 엘로힘 메라헤페트 알 프네 하마임',
        words: [
          ['רוּחַ', '루아흐', '영, 바람', '영/바람/숨을 겸하는 단어'],
          ['מְרַחֶפֶת', '메라헤페트', '운행하시니라', "'품고 날아오르다'의 어감 — 신명기 32:11(어미새)과 동일 어근"],
          ['תְּהוֹם', '테홈', '깊음', "신격화되지 않은 '깊은 물'"],
        ],
        refs: '창 1:2',
        src: 'MASORETIC TEXT',
      },
      ORIG26: {
        type: '원어·신학',
        title: '창세기 1:26 히브리어 — 우리의 형상대로',
        conf: { 본문: 'A', 해석: 'C' },
        line: 'נַעֲשֶׂה אָדָם בְּצַלְמֵנוּ כִּדְמוּתֵנוּ',
        translit: '나아세 아담 베찰메누 키드무테누',
        words: [
          ['נַעֲשֶׂה', '나아세', '우리가 만들자', '복수 화법 — 왕정 화법/천회 상의 등 견해 병존'],
          ['בְּצַלְמֵנוּ', '베찰메누', '우리의 형상대로', "첼렘(צֶלֶם) — '형상·대표자'의 어감"],
          ['כִּדְמוּתֵנוּ', '키드무테누', '우리의 모양대로', '데무트(דְּמוּת) — 형상과 병렬'],
        ],
        refs: '창 1:26',
        src: 'MASORETIC TEXT',
      },
      SYM1: { type: '이미지', title: '첫째 날 — 빛의 창조', symbols: [['ic-light', '빛']], conf: { 본문: 'A' }, cap: "'빛이 있으라' — 추상적 사건이므로 심볼(선화 아이콘)+텍스트로 표현합니다.", refs: '창 1:3-5', src: '자체 제작 SVG 심볼' },
      SYM2: { type: '이미지', title: '둘째 날 — 창공과 물', symbols: [['ic-sky', '창공(하늘)'], ['ic-water', '물']], conf: { 본문: 'A' }, cap: '위아래의 물을 가르는 창공(라키아) — 구분의 날.', refs: '창 1:6-8', src: '자체 제작 SVG 심볼' },
      SYM3: { type: '이미지', title: '셋째 날 — 마른 땅과 식물', symbols: [['ic-land', '마른 땅'], ['ic-plant', '식물']], conf: { 본문: 'A' }, cap: '물이 한 곳으로 모이고 땅이 드러나며, 땅이 식물을 낳습니다.', refs: '창 1:9-13', src: '자체 제작 SVG 심볼' },
      SYM4: { type: '이미지', title: '넷째 날 — 해·달·별', symbols: [['ic-sun', '태양'], ['ic-moon', '달'], ['ic-star', '별들']], conf: { 본문: 'A' }, cap: "고유 이름 없이 '큰 광명체, 작은 광명체, 별들'로 불리는 피조물.", refs: '창 1:14-19', src: '자체 제작 SVG 심볼' },
      SYM5: { type: '이미지', title: '다섯째 날 — 물고기와 새', symbols: [['ic-fish', '물고기'], ['ic-bird', '새']], conf: { 본문: 'A' }, cap: "첫 축복('생육하고 번성하라')을 받는 생명들.", refs: '창 1:20-23', src: '자체 제작 SVG 심볼' },
      SYM6: { type: '이미지', title: '여섯째 날 — 짐승과 사람', symbols: [['ic-beast', '짐승'], ['ic-human', '사람']], conf: { 본문: 'A' }, cap: '하나님의 형상으로 지어진 사람 — 창조의 정점.', refs: '창 1:24-31', src: '자체 제작 SVG 심볼' },
      CHART: {
        type: '도표·연표',
        title: '창조 7일 구조표 — 형태(구분)와 채움(생명)',
        conf: { 본문: 'A', 해석: 'B' },
        chart: true,
        head: ['날', '형태를 세우다 (구분)', '', '채우다 (생명)', '구절'],
        rows: [
          ['1일', '빛 — 낮과 밤의 구분', '↔', '4일: 해·달·별 (빛의 영역)', '1:3-5 / 1:14-19'],
          ['2일', '창공 — 위 아래 물의 구분', '↔', '5일: 물의 생물과 새 (물·하늘 영역)', '1:6-8 / 1:20-23'],
          ['3일', '육지 — 땅과 바다의 구분 + 식물', '↔', '6일: 육지 동물과 사람 (땅의 영역)', '1:9-13 / 1:24-31'],
          ['7일', '안식일 — 창조 완성과 거룩함 구분', '', '', '2:1-3'],
        ],
        refs: '창 1:1~2:3',
        src: '이음성경 지식 팩',
      },
      ENTS: {
        type: '인물·개념',
        title: '관련 인물·개념',
        chips: [
          ['PERSON.GOD', '하나님', 'אֱלֹהִים', '#B18C55'],
          ['CONCEPT.CREATION', '창조 · 바라', 'בָּרָא', '#927DA7'],
          ['CONCEPT.TOHU_VAVOHU', '혼돈과 공허', 'תֹהוּ וָבֹהוּ', '#927DA7'],
          ['CONCEPT.RUACH_ELOHIM', '하나님의 영', 'רוּחַ אֱלֹהִים', '#927DA7'],
          ['CONCEPT.IMAGO_DEI', '하나님의 형상 · 첼렘', 'צֶלֶם', '#927DA7'],
          ['CONCEPT.BARAK', '축복 · 바라크', 'בֵּרַךְ', '#927DA7'],
        ],
      },
    },
  },
  'GEN.2': {
    pack_id: 'PACK.GEN.002',
    book_id: 'GEN',
    chapter: 2,
    units: {
      '1': ['일곱째 날 — 안식일', ['G2_BG7', 'G2_SYM7', 'G2_CHART7'], 3],
      '2': ['일곱째 날 — 안식일', ['G2_BG7', 'G2_SYM7', 'G2_CHART7'], 3],
      '3': ['일곱째 날 — 안식일', ['G2_BG7', 'G2_SYM7', 'G2_CHART7'], 3],
      '4': ['두 번째 창조 서사 — 에덴을 향하여', ['G2_BG20', 'G2_CHART2'], null],
      '5': ['두 번째 창조 서사 — 에덴을 향하여', ['G2_BG20', 'G2_CHART2'], null],
      '6': ['아담 — 흙과 생명의 숨', ['G2_BG21', 'G2_ORIG7', 'G2_ENTS'], null],
      '7': ['아담 — 흙과 생명의 숨', ['G2_BG21', 'G2_ORIG7', 'G2_ENTS'], null],
      '8': ['에덴 — 네 갈래 강의 물줄기', ['G2_BG22', 'G2_SYM_RIVER', 'G2_CHARTED'], null],
      '9': ['에덴 — 네 갈래 강의 물줄기', ['G2_BG22', 'G2_SYM_RIVER', 'G2_CHARTED'], null],
      '10': ['에덴 — 네 갈래 강의 물줄기', ['G2_BG22', 'G2_SYM_RIVER', 'G2_CHARTED'], null],
      '11': ['에덴 — 네 갈래 강의 물줄기', ['G2_BG22', 'G2_SYM_RIVER', 'G2_CHARTED'], 0],
      '12': ['에덴 — 네 갈래 강의 물줄기', ['G2_BG22', 'G2_SYM_RIVER', 'G2_CHARTED'], null],
      '13': ['에덴 — 네 갈래 강의 물줄기', ['G2_BG22', 'G2_SYM_RIVER', 'G2_CHARTED'], 1],
      '14': ['에덴 — 네 갈래 강의 물줄기', ['G2_BG22', 'G2_SYM_RIVER', 'G2_CHARTED'], 2],
      '15': ['에덴의 일감과 첫 명령', ['G2_BG23', 'G2_SYM_TREE'], null],
      '16': ['에덴의 일감과 첫 명령', ['G2_BG23', 'G2_SYM_TREE'], null],
      '17': ['에덴의 일감과 첫 명령', ['G2_BG23', 'G2_SYM_TREE'], null],
      '18': ["'돕는 짝'의 필요", ['G2_BG24'], null],
      '19': ["'돕는 짝'의 필요", ['G2_BG24'], null],
      '20': ["'돕는 짝'의 필요", ['G2_BG24'], null],
      '21': ['여자의 창조와 결혼', ['G2_BG25', 'G2_ORIG24', 'G2_ENTS'], null],
      '22': ['여자의 창조와 결혼', ['G2_BG25', 'G2_ORIG24', 'G2_ENTS'], null],
      '23': ['여자의 창조와 결혼', ['G2_BG25', 'G2_ORIG24', 'G2_ENTS'], null],
      '24': ['여자의 창조와 결혼', ['G2_BG25', 'G2_ORIG24', 'G2_ENTS'], null],
      '25': ['여자의 창조와 결혼', ['G2_BG25', 'G2_ORIG24', 'G2_ENTS'], null],
    },
    assets: {
      G2_BG7: { type: '본문 이해', title: '일곱째 날 — 안식일, 창조의 완성', conf: { 본문: 'A', 해석: 'B' }, body: "일곱째 날은 창조 행위 없이 축복과 거룩함으로 구분되는 유일한 날입니다. 창조가 끝없는 과정이 아니라 '완성된 것'으로 제시되며, 안식일은 창조의 목적이 하나님과의 안식(교제)에 있음을 가리킵니다. 이후 시내산 언약에서 이스라엘 안식일 규례의 근거가 됩니다(출 20:8-11).", refs: '창 2:1-3', src: '이음성경 지식 팩' },
      G2_SYM7: { type: '이미지', title: '일곱째 날 — 안식', symbols: [['ic-rest', '안식']], conf: { 본문: 'A' }, cap: '창조 행위 없이 축복과 거룩함으로 구분되는 날.', refs: '창 2:1-3', src: '자체 제작 SVG 심볼' },
      G2_CHART7: { type: '도표·연표', title: '창조 7일 구조표 — 형태(구분)와 채움(생명)', conf: { 본문: 'A', 해석: 'B' }, chart: true, head: ['날', '형태를 세우다 (구분)', '', '채우다 (생명)', '구절'], rows: [['1일', '빛 — 낮과 밤의 구분', '↔', '4일: 해·달·별', '1:3-5 / 1:14-19'], ['2일', '창공 — 위 아래 물의 구분', '↔', '5일: 물의 생물과 새', '1:6-8 / 1:20-23'], ['3일', '육지 — 땅과 바다의 구분 + 식물', '↔', '6일: 육지 동물과 사람', '1:9-13 / 1:24-31'], ['7일', '안식일 — 창조 완성과 거룩함 구분', '', '', '2:1-3']], refs: '창 1:1~2:3', src: '이음성경 지식 팩' },
      G2_BG20: { type: '본문 이해', title: "두 번째 서사 — '하늘과 땅의 내력' 계승 문형", conf: { 본문: 'A', 해석: 'B' }, body: "2:4은 '이것은 하늘과 땅이 창조될 때의 내력이라'로 시작합니다. '내력'(톨레도트)은 창세기 전체를 구성하는 계승 문형으로, 1장의 우주적 창조 기록 이후 2장은 사람을 중심으로 한 상세 서사로 확대됩니다. 여기서부터 하나님의 이름이 '여호와 하나님'(야훼 엘로힘)으로 표기됩니다.", refs: '창 2:4-7', src: '이음성경 지식 팩' },
      G2_CHART2: { type: '도표·연표', title: '창세기 1장과 2장 — 관점의 대조', conf: { 본문: 'A', 해석: 'B' }, chart: true, head: ['구분', '1장 (1:1~2:3)', '2장 (2:4~25)'], rows: [['시점', '우주 전체의 창조 순서', '사람과 정원을 중심으로 한 상세 서사'], ['하나님 호칭', '엘로힘 (하나님)', "야훼 엘로힘 (개역 '여호와 하나님')"], ['반복 문형', "'~하시니', '좋았더라'의 평가", '토기와 정원 묘사의 상세 전개'], ['관계', '요약 — 창조의 전체 틀', '확대 — 사람이 놓인 세계의 상세']], refs: '창 1:1~2:25', src: '이음성경 지식 팩' },
      G2_BG21: { type: '본문 이해', title: '아담 — 흙에서 빚어진 생령', conf: { 본문: 'A', 해석: 'B' }, body: "'아담'은 '흙'(아다마)과 같은 어근으로, 사람의 물질적 연약함을 이름에 새겨 놓습니다. 하나님은 코에 생명의 숨을 불어넣으시고 사람이 '생령'(네페쉬 하야)이 되었습니다.", refs: '창 2:5-7', src: '이음성경 지식 팩' },
      G2_ORIG7: { type: '원어·신학', title: '창세기 2:7 히브리어 — 생명의 숨', conf: { 본문: 'A', 해석: 'B' }, line: 'וַיִּיצֶר יְהוָה אֱלֹהִים אֶת־הָאָדָם עָפָר מִן־הָאֲדָמָה וַיִּפַּח בְּאַפָּיו נִשְׁמַת חַיִּים וַיְהִי הָאָדָם לְנֶפֶשׁ חַיָּה', translit: '와이이체르 예호와 엘로힘 에트 하아담 아파르 민 하아다마 와이파흐 베아파이브 니쉬마트 하이임 와예히 하아담 레네페쉬 하야', words: [['וַיִּיצֶר', '와이이체르', '지으시며', '도공이 흙을 빚는 어감 (렘 18장과 동일 어근)'], ['אָדָם / אֲדָמָה', '아담 / 아다마', '사람 / 흙', '같은 어근 — 사람의 물질적 연약함을 이름에 담음'], ['נִשְׁמַת חַיִּים', '니쉬마트 하이임', '생명의 숨', '생명을 부여하는 하나님의 호흡'], ['נֶפֶשׁ', '네페쉬', '생령, 호흡하는 존재', '살아 숨 쉬는 전인적 존재']], refs: '창 2:7', src: 'MASORETIC TEXT' },
      G2_BG22: { type: '본문 이해', title: '에덴 — 네 갈래 강의 물줄기', conf: { 본문: 'A', 지리: 'C' }, body: '에덴에 하나의 강이 흘러 동산을 적시고, 그 강이 거기서부터 네 갈래로 나뉩니다(비손·기혼·힛데겔·유브라데). 힛데겔(티그리스)과 유브라데는 동정이 유력하지만, 비손과 기혼의 위치는 학계에서 논쟁 중(지리 C)이라 에덴의 정확한 위치는 확정되지 않습니다. 따라서 지도 대신 강 구조 도표로 표현합니다.', refs: '창 2:8-14', src: '이음성경 지식 팩' },
      G2_SYM_RIVER: { type: '이미지', title: '에덴 — 한 강에서 나뉜 네 갈래', symbols: [['ic-river', '네 갈래 강'], ['ic-tree', '에덴 동산']], conf: { 본문: 'A' }, cap: '하나의 강이 네 근원으로 나뉘어 동산을 적십니다.', refs: '창 2:8-14', src: '자체 제작 SVG 심볼' },
      G2_CHARTED: { type: '도표·연표', title: '에덴 강 구조표 — 네 갈래의 동정 현황', conf: { 본문: 'A', 지리: 'C' }, chart: true, head: ['강 (개역 표기)', '본문 기록', '현대 동정', '확실도', '구절'], rows: [['비손', '금과 베델리엄과 호마노가 있는 하윌라 온 땅을 두름', '아라비아 방면 설 등', 'C', '2:11-12'], ['기혼', '구스 온 땅을 두름', '누비아 / 메소포타미아 설 병존', 'C', '2:13'], ['힛데겔', '앗수르 동쪽으로 흐름', '티그리스 강 — 유력', 'B', '2:14'], ['유브라데', '넷째 강 이름만 기록', '유프라테스 강 — 확정', 'A', '2:14']], refs: '창 2:10-14', src: '이음성경 지식 팩' },
      G2_BG23: { type: '본문 이해', title: '에덴의 일감과 첫 명령', conf: { 본문: 'A', 해석: 'B' }, body: "사람을 에덴에 둔 목적은 '경작하며 지키게' 함이었습니다. '경작하다'(아바드)는 '섬기다'와, '지키다'(샤마르)는 '살피다·보존하다'와 같은 단어로, 노동은 저주가 아니라 창조 질서 안의 소명입니다.", refs: '창 2:15-17', src: '이음성경 지식 팩' },
      G2_SYM_TREE: { type: '이미지', title: '동산 가운데의 두 나무', symbols: [['ic-tree', '생명나무'], ['ic-tree', '선악을 알게 하는 나무']], conf: { 본문: 'A' }, cap: '생명나무와 선악을 알게 하는 나무 — 자유와 경계의 표지.', refs: '창 2:9, 2:16-17', src: '자체 제작 SVG 심볼' },
      G2_BG24: { type: '본문 이해', title: "'돕는 배필'의 필요", conf: { 본문: 'A' }, body: "'사람이 혼자 사는 것이 좋지 아니하니'는 창조 기록의 첫 부정 평가입니다. '돕는 배필'(에제르 케네그도)은 '그와 마주 보는 적절한 돕는 자'라는 뜻으로, 시편에서 하나님을 '도움'(에제르)이라 부를 때도 같은 단어를 씁니다.", refs: '창 2:18-20', src: '이음성경 지식 팩' },
      G2_BG25: { type: '본문 이해', title: '여자의 창조와 결혼', conf: { 본문: 'A', 해석: 'B' }, body: "아담의 갈빗대로 여자가 지어지고 '내 뼈 중의 뼈요 살 중의 살'로 불립니다. 2:24은 '이러므로 남자가 부모를 떠나… 한 몸을 이룰지로다'로 결혼의 원형을 선언하며, '여자'(이샤)와 '남자'(이쉬)는 음운적 연결을 이룹니다.", refs: '창 2:21-25', src: '이음성경 지식 팩' },
      G2_ORIG24: { type: '원어·신학', title: '창세기 2:24 히브리어 — 한 몸을 이룰지로다', conf: { 본문: 'A' }, line: 'עַל־כֵּן יַעֲזָב־אִישׁ אֶת־אָבִיו וְאֶת־אִמּוֹ וְדָבַק בְּאִשְׁתּוֹ וְהָיוּ לְבָשָׂר אֶחָד', translit: '알켄 야아조브 이쉬 에트 아비브 베에트 이모 베다바크 베이쉬토 베하유 르바사르 에하드', words: [['עַל־כֵּן', '알켄', '이러므로', '여자의 창조 서사에 뿌리를 둔 결론 표지'], ['יַעֲזָב', '야아조브', '떠나며', "부모 곁을 '내어 놓고' 새 가정을 이룸"], ['וְדָבַק', '베다바크', '연합하여', "'달라붙어 굳어지는' 언약적 어휘 (신 10:20과 동일 어근)"], ['לְבָשָׂר אֶחָד', '르바사르 에하드', '한 몸이 되어', '예수께서 결혼의 원형으로 인용하신 구절(마 19:5)']], refs: '창 2:24', src: 'MASORETIC TEXT' },
      G2_ENTS: { type: '인물·개념', title: '관련 인물·개념', chips: [['PERSON.ADAM', '아담', 'אָדָם', '#B18C55'], ['PERSON.WOMAN', '여자 (하와)', 'אִשָּׁה', '#B18C55'], ['PLACE.EDEN', '에덴', 'עֵדֶן', '#658AA6'], ['CONCEPT.NEPHESH', '생령 · 네페쉬', 'נֶפֶשׁ', '#927DA7'], ['CONCEPT.AVODAH', '섬김/경작 · 아보다', 'עֲבֹדָה', '#927DA7'], ['CONCEPT.EZER_KENEGDO', '돕는 배필', 'עֵזֶר כְּנֶגְדּוֹ', '#927DA7']] },
    },
  },
  'GEN.3': {
    pack_id: 'PACK.GEN.003',
    book_id: 'GEN',
    chapter: 3,
    units: {
      '1': ['뱀의 유혹 — 말씀의 왜곡', ['G3_BG30', 'G3_ORIG1', 'G3_SYM_SERP', 'G3_CHART_T', 'G3_ENTS'], 0],
      '2': ['뱀의 유혹 — 말씀의 왜곡', ['G3_BG30', 'G3_ORIG1', 'G3_SYM_SERP', 'G3_CHART_T'], 0],
      '3': ['뱀의 유혹 — 말씀의 왜곡', ['G3_BG30', 'G3_ORIG1', 'G3_SYM_SERP', 'G3_CHART_T'], 0],
      '4': ['뱀의 유혹 — 말씀의 왜곡', ['G3_BG30', 'G3_ORIG1', 'G3_SYM_SERP', 'G3_CHART_T'], 0],
      '5': ['뱀의 유혹 — 말씀의 왜곡', ['G3_BG30', 'G3_ORIG1', 'G3_SYM_SERP', 'G3_CHART_T'], 0],
      '6': ['눈이 밝아지고 — 첫 부끄러움', ['G3_BG31', 'G3_CHART_T'], 1],
      '7': ['눈이 밝아지고 — 첫 부끄러움', ['G3_BG31', 'G3_CHART_T'], 1],
      '8': ['하나님의 부름 — 네가 어디 있느냐', ['G3_BG32'], null],
      '9': ['하나님의 부름 — 네가 어디 있느냐', ['G3_BG32'], null],
      '10': ['하나님의 부름 — 네가 어디 있느냐', ['G3_BG32'], null],
      '11': ['하나님의 부름 — 네가 어디 있느냐', ['G3_BG32'], null],
      '12': ['하나님의 부름 — 네가 어디 있느냐', ['G3_BG32'], null],
      '13': ['하나님의 부름 — 네가 어디 있느냐', ['G3_BG32'], null],
      '14': ['원복음 — 여자의 후손', ['G3_BG33', 'G3_ORIG15'], null],
      '15': ['원복음 — 여자의 후손', ['G3_BG33', 'G3_ORIG15', 'G3_ENTS'], null],
      '16': ['심판의 선고', ['G3_BG34', 'G3_CHART_J'], 2],
      '17': ['심판의 선고', ['G3_BG34', 'G3_CHART_J'], 3],
      '18': ['심판의 선고', ['G3_BG34', 'G3_CHART_J'], 3],
      '19': ['심판의 선고', ['G3_BG34', 'G3_CHART_J'], 3],
      '20': ['가죽 옷 — 하나님의 마련', ['G3_BG35', 'G3_ORIG21', 'G3_SYM_CLOTH', 'G3_ENTS'], null],
      '21': ['가죽 옷 — 하나님의 마련', ['G3_BG35', 'G3_ORIG21', 'G3_SYM_CLOTH'], null],
      '22': ['에덴 추방과 두루 도는 불 칼', ['G3_BG36', 'G3_SYM_FLAME'], null],
      '23': ['에덴 추방과 두루 도는 불 칼', ['G3_BG36', 'G3_SYM_FLAME'], null],
      '24': ['에덴 추방과 두루 도는 불 칼', ['G3_BG36', 'G3_SYM_FLAME'], null],
    },
    assets: {
      G3_BG30: { type: '본문 이해', title: '뱀의 유혹 — 말씀을 왜곡하는 전략', conf: { 본문: 'A', 해석: 'B' }, body: "뱀의 첫말은 질문의 형태('하나님이 참으로 동산 모든 나무의 열매를 먹지 말라 하시더냐')로, 실제 명령(2:16-17)을 전면 금지처럼 왜곡합니다. 이어 '결코 죽지 아니하리라'며 하나님의 말씀을 정면으로 부정합니다. '간교하다'(아룸)는 2:25의 '벌거벗었으나'(아루밈)와 같은 어근으로, 무방비한 순수함과 간교한 뱀을 나란히 놓는 문학적 장치입니다.", refs: '창 3:1-5', src: '이음성경 지식 팩' },
      G3_ORIG1: { type: '원어·신학', title: '창세기 3:1 히브리어 — 간교한 뱀', conf: { 본문: 'A', 해석: 'B' }, line: 'וְהַנָּחָשׁ הָיָה עָרוּם מִכֹּל חַיַּת הַשָּׂדֶה אֲשֶׁר עָשָׂה יְהוָה אֱלֹהִים', translit: '베하나하쉬 하야 아룸 미콜 하야트 하사데 아쉐르 아사 예호와 엘로힘', words: [['נָחָשׁ', '나하쉬', '뱀', '창 3장에서는 피조물(들짐승)로 소개되며, 신약(계 12:9)에서 옛 뱀 사탄으로 연결됨'], ['עָרוּם', '아룸', '간교한', "2:25의 '아루밈'(벌거벗음)과 어근을 공유하는 언어유희"], ['מִכֹּל', '미콜', '모든 것보다', '들짐승 중 가장']], refs: '창 3:1', src: 'MASORETIC TEXT' },
      G3_SYM_SERP: { type: '이미지', title: '뱀 — 들짐승 중 가장 간교한 자', symbols: [['ic-serpent', '뱀']], conf: { 본문: 'A' }, cap: '여호와 하나님이 지으신 들짐승 중 가장 간교한 뱀.', refs: '창 3:1', src: '자체 제작 SVG 심볼' },
      G3_CHART_T: { type: '도표·연표', title: '유혹의 3단 구조 — 창 3:6과 요일 2:16의 대조', conf: { 본문: 'A', 해석: 'B' }, chart: true, head: ['단계', '창 3:6 본문 표현', '요일 2:16 대조', '구절'], rows: [['보다 · 먹을 만하다', "'먹음직도 하고'", '육신의 정욕', '창 3:6'], ['탐내다', "'보암직도 하고'", '안목의 정욕', '창 3:6'], ['취하다', "'지혜롭게 할 만큼 탐스럽기도 한'", '이생의 자랑', '창 3:6']], refs: '창 3:6 · 요한일서 2:16', src: '이음성경 지식 팩' },
      G3_BG31: { type: '본문 이해', title: '눈이 밝아졌으나 — 첫 부끄러움', conf: { 본문: 'A', 해석: 'B' }, body: "뱀의 말대로 '눈이 밝아졌으나' 열린 눈이 처음 본 것은 자기들의 벗은 몸이었습니다. 무화과나무 잎을 엮어 치마로 삼는 행위는 스스로를 가리려는 첫 시도이며, 이후 하나님이 지어 입히시는 가죽 옷(3:21)과 대비됩니다.", refs: '창 3:6-7', src: '이음성경 지식 팩' },
      G3_BG32: { type: '본문 이해', title: "'네가 어디 있느냐' — 심판 앞의 부름", conf: { 본문: 'A' }, body: "하나님의 첫 질문은 위치 확인이 아니라 관계 회복을 향한 부름입니다. 그러나 아담은 여자를, 여자는 뱀을 가리키며 책임을 전가합니다.", refs: '창 3:8-13', src: '이음성경 지식 팩' },
      G3_BG33: { type: '본문 이해', title: '원복음 — 여자의 후손이 뱀의 머리를 상하게 하리라', conf: { 본문: 'A', 해석: 'B' }, body: "뱀에 대한 선고 가운데 '여자의 후손은 네 머리를 상하게 할 것이요'라는 약속이 놓입니다. 교회 전통은 이 구절을 '원복음'(protoevangelium, 첫 복음)이라 불러 메시아 승리의 첫 예언으로 읽습니다.", refs: '창 3:14-15', src: '이음성경 지식 팩' },
      G3_ORIG15: { type: '원어·신학', title: '창세기 3:15 히브리어 — 원수와 후손', conf: { 본문: 'A', 해석: 'B' }, line: 'וְאֵיבָה אָשִׁית בֵּינְךָ וּבֵין הָאִשָּׁה וּבֵין זַרְעֲךָ וּבֵין זַרְעָהּ הוּא יְשׁוּפְךָ רֹאשׁ וְאַתָּה תְּשׁוּפֶנּוּ עָקֵב', translit: '베에이바 아쉬트 베인카 우베인 하이샤 우베인 자르아카 우베인 자르아 후 이쉬프카 로쉬 베아타 테슈펜누 아케브', words: [['אֵיבָה', '에이바', '원수 되게 함', '하나님이 두시는 영적 대립 구도'], ['זֶרַע', '제라', '씨, 후손', '단수로 읽는 메시아 독해와 집합적 후손 독해가 병존'], ['הוּא', '후', '그(가)', '씨를 지칭하는 단수 대명사'], ['יְשׁוּפְךָ', '이쉬프카', '상하게 할 것이요', "'으깨다/치다'의 어감 — 머리와 발꿈치의 대비"]], refs: '창 3:15', src: 'MASORETIC TEXT' },
      G3_BG34: { type: '본문 이해', title: '심판의 선고 — 뱀, 여자, 아담', conf: { 본문: 'A' }, body: "선고는 유혹에 응답한 순서의 역순(뱀 → 여자 → 아담)으로 내려집니다. 뱀에게만 직접 '저주'(아라르)가 선언되며, 사람 대신 사람이 경작하던 '땅'이 저주를 받습니다.", refs: '창 3:14-19', src: '이음성경 지식 팩' },
      G3_CHART_J: { type: '도표·연표', title: '심판 선고 구조 — 대상과 내용', conf: { 본문: 'A' }, chart: true, head: ['대상', '선고 내용', '구절'], rows: [['뱀', '모든 가축·들짐승보다 저주받고 배로 다니며 흙을 먹을 것', '3:14'], ['뱀과 여자 (후손) 사이', '원수 — 여자의 후손이 뱀의 머리를 상할 것 (원복음)', '3:15'], ['여자', '임신하는 고통과 남편의 다스림', '3:16'], ['아담', '땅이 저주받아 수고로 소산을 먹고 흙으로 돌아감', '3:17-19']], refs: '창 3:14-19', src: '이음성경 지식 팩' },
      G3_BG35: { type: '본문 이해', title: '가죽 옷 — 하나님이 직접 마련하신 의복', conf: { 본문: 'A', 해석: 'B' }, body: "아담은 아내에게 '하와'(모든 산 자의 어머니)라 이름을 붙입니다. 하나님은 무화과나무 잎 치마 대신 가죽 옷(카트노트 오르)을 지어 입히시며 은혜로운 보호를 베푸십니다.", refs: '창 3:20-21', src: '이음성경 지식 팩' },
      G3_ORIG21: { type: '원어·신학', title: '창세기 3:21 히브리어 — 가죽 옷', conf: { 본문: 'A' }, line: 'וַיַּעַשׂ יְהוָה אֱלֹהִים לְאָדָם וּלְאִשְׁתּוֹ כָּתְנוֹת עוֹר וַיַּלְבִּשֵׁם', translit: '와야아스 예호와 엘로힘 레아담 울레이쉬토 카트노트 오르 와얄비솸', words: [['וַיַּעַשׂ', '와야아스', '지으시고', "창조 기록의 동사 '아사' — 하나님의 새로운 마련"], ['כָּתְנוֹת עוֹר', '카트노트 오르', '가죽 옷', '3:7의 무화과 잎 치마와 대비되는 하나님의 마련'], ['וַיַּלְבִּשֵׁם', '와얄비솸', '입히시니라', '사람의 행위가 아닌 하나님의 주도적 은혜']], refs: '창 3:21', src: 'MASORETIC TEXT' },
      G3_SYM_CLOTH: { type: '이미지', title: '가죽 옷 — 하나님이 지어 입히신 의복', symbols: [['ic-cloth', '가죽 옷']], conf: { 본문: 'A' }, cap: '무화과나무 잎 대신 하나님이 지어 입히신 가죽 옷.', refs: '창 3:7, 3:21', src: '자체 제작 SVG 심볼' },
      G3_BG36: { type: '본문 이해', title: '에덴 추방과 두루 도는 불 칼', conf: { 본문: 'A', 해석: 'C' }, body: '사람이 죄 가운데 생명나무 열매를 먹어 영생할까 하여 하나님은 그를 에덴에서 내보내고 그룹들과 두루 도는 불 칼로 생명나무의 길을 지키십니다. 이후 생명나무는 요한계시록 22장에서 회복되어 다시 등장합니다.', refs: '창 3:22-24', src: '이음성경 지식 팩' },
      G3_SYM_FLAME: { type: '이미지', title: '두루 도는 불 칼', symbols: [['ic-flame', '불 칼']], conf: { 본문: 'A' }, cap: '생명나무로 가는 길을 지키는 그룹들과 두루 도는 불 칼.', refs: '창 3:24', src: '자체 제작 SVG 심볼' },
      G3_ENTS: { type: '인물·개념', title: '관련 인물·개념', chips: [['PERSON.SERPENT', '뱀', 'נָחָשׁ', '#B18C55'], ['PERSON.EVE', '하와', 'חַוָּה', '#B18C55'], ['PERSON.ADAM', '아담', 'אָדָם', '#B18C55'], ['CONCEPT.PROTOEVANGELIUM', '원복음', '', '#927DA7'], ['CONCEPT.ZERA', '씨 · 제라', 'זֶרַע', '#927DA7'], ['CONCEPT.KUTONOT_OR', '가죽 옷', 'כָּתְנוֹת עוֹר', '#927DA7'], ['PLACE.EDEN', '에덴', 'עֵדֶן', '#658AA6']] },
    },
  },
  'GEN.4': {
    pack_id: 'PACK.GEN.004',
    book_id: 'GEN',
    chapter: 4,
    units: {
      '1': ['예물의 문제 — 아벨과 가인', ['G4_BG41', 'G4_CHART', 'G4_SYM_OFF'], 2],
      '2': ['예물의 문제 — 아벨과 가인', ['G4_BG41', 'G4_CHART', 'G4_SYM_OFF'], 2],
      '3': ['예물의 문제 — 아벨과 가인', ['G4_BG41', 'G4_CHART', 'G4_SYM_OFF'], 2],
      '4': ['예물의 문제 — 아벨과 가인', ['G4_BG41', 'G4_CHART', 'G4_SYM_OFF'], 2],
      '5': ['예물의 문제 — 아벨과 가인', ['G4_BG41', 'G4_CHART', 'G4_SYM_OFF'], 2],
      '6': ['죄가 문에 엎드려 있다', ['G4_BG42', 'G4_ORIG7'], null],
      '7': ['죄가 문에 엎드려 있다', ['G4_BG42', 'G4_ORIG7'], null],
      '8': ['죄가 문에 엎드려 있다', ['G4_BG42', 'G4_ORIG7'], null],
      '9': ['심판과 가인의 표', ['G4_BG43'], null],
      '10': ['심판과 가인의 표', ['G4_BG43'], null],
      '11': ['심판과 가인의 표', ['G4_BG43'], null],
      '12': ['심판과 가인의 표', ['G4_BG43'], null],
      '13': ['심판과 가인의 표', ['G4_BG43'], null],
      '14': ['심판과 가인의 표', ['G4_BG43'], null],
      '15': ['심판과 가인의 표', ['G4_BG43'], null],
      '16': ['심판과 가인의 표', ['G4_BG43'], null],
      '17': ['라멕의 후손 — 도시와 기술', ['G4_BG44'], null],
      '18': ['라멕의 후손 — 도시와 기술', ['G4_BG44'], null],
      '19': ['라멕의 후손 — 도시와 기술', ['G4_BG44'], null],
      '20': ['라멕의 후손 — 도시와 기술', ['G4_BG44'], null],
      '21': ['라멕의 후손 — 도시와 기술', ['G4_BG44'], null],
      '22': ['라멕의 후손 — 도시와 기술', ['G4_BG44'], null],
      '23': ['라멕의 칼 노래 — 폭력의 증폭', ['G4_BG44'], null],
      '24': ['라멕의 칼 노래 — 폭력의 증폭', ['G4_BG44'], null],
      '25': ['셋 — 형상의 계승', ['G4_BG45'], null],
      '26': ['셋 — 여호와의 이름을 부르기 시작함', ['G4_BG45', 'G4_ORIG26'], null],
    },
    assets: {
      G4_BG41: { type: '본문 이해', title: '예물의 문제 — 본문이 강조하는 점', conf: { 본문: 'A', 해석: 'C' }, body: "아벨의 예물은 '양의 첫 새끼와 그 기름'이었고 가인의 예물은 '땅의 소산'이었습니다. 창세기 본문 자체는 열납 여부의 구체적 이유를 길게 설명하지 않으며(히 11:4은 '믿음으로'라고 해석), 4장에서는 분노한 가인에게 하나님이 직접 다가와 질문하시는 장면에 초점을 둡니다.", refs: '창 4:1-5', src: '이음성경 지식 팩' },
      G4_CHART: { type: '도표·연표', title: '가인과 아벨 — 본문 묘사 대조', conf: { 본문: 'A' }, chart: true, head: ['구분', '아벨', '가인'], rows: [['이름 어원', "'숨/헛됨'(헤벨)의 어감", "'얻음'(카나) — 하와의 고백에서 유래"], ['직업', '양 치는 자', '농사하는 자'], ['제물', '양의 첫 새끼와 그 기름 (상세 묘사)', '땅의 소산 (단순 기록)'], ['하나님의 응답', '아벨과 그의 제물은 받으셨으나', '가인과 그의 제물은 받지 아니하심'], ['후손', '기록 없음 (셋이 대신함)', '에녹 성 — 라멕 계보']], refs: '창 4:1-5 · 4:17-24', src: '이음성경 지식 팩' },
      G4_SYM_OFF: { type: '이미지', title: '제물 — 첫 예배의 드림', symbols: [['ic-offering', '제물'], ['ic-flame', '열납의 상징']], conf: { 본문: 'A' }, cap: '제단이나 불에 대한 직접 묘사 없이 제물 드림의 사건이 기록되어 있습니다.', refs: '창 4:3-4', src: '자체 제작 SVG 심볼' },
      G4_BG42: { type: '본문 이해', title: "'죄가 문에 엎드려 있느니라' — 첫 의인화", conf: { 본문: 'A', 해석: 'B' }, body: "성경에서 '죄'(하타트)가 처음 등장하는 4:7에서 죄는 마치 문 밖에 웅크린 맹수처럼 묘사되며, 가인은 그것을 '다스려야'(마샬) 합니다.", refs: '창 4:6-8', src: '이음성경 지식 팩' },
      G4_ORIG7: { type: '원어·신학', title: '창세기 4:7 히브리어 — 문에 엎드린 죄', conf: { 본문: 'A', 해석: 'B' }, line: 'לַפֶּתַח חַטָּאת רֹבֵץ וְאֵלֶיךָ תְּשׁוּקָתוֹ וְאַתָּה תִּמְשָׁל־בּוֹ', translit: '라페타흐 하타트 로베츠 베엘레이카 테슈카토 베아타 팀샬 보', words: [['חַטָּאת', '하타트', '죄', '성경에서 처음 등장하는 죄의 용어'], ['רֹבֵץ', '로베츠', '엎드려 있다', '사나운 짐승이 먹이를 노리며 웅크린 모습'], ['תְּשׁוּקָה', '테슈카', '원함/욕구', '3:16과 같은 단어로 죄의 지배 욕구를 묘사'], ['תִּמְשָׁל', '팀샬', '다스릴지니라', '죄의 충동에 굴복하지 말고 제어하라는 명령']], refs: '창 4:7', src: 'MASORETIC TEXT' },
      G4_BG43: { type: '본문 이해', title: '가인의 표 — 생명을 보호하는 표징', conf: { 본문: 'A', 해석: 'C' }, body: "'가인에게 표를 주사'라는 본문은 그 표의 모양을 설명하지 않지만, 기능은 분명합니다(누구든지 그를 만나면 죽이지 못하게 하심). 심판 속에서도 생명을 보존하시는 긍휼이 나타납니다.", refs: '창 4:9-16', src: '이음성경 지식 팩' },
      G4_BG44: { type: '본문 이해', title: '도시·목축·음악·금속 — 문명의 기원과 폭력', conf: { 본문: 'A', 해석: 'B' }, body: '가인 계보에는 에녹 성(17절), 야발의 가축(20절), 유발의 수금과 퉁소(21절), 두발가인의 구리와 쇠 기구(22절)가 나열되고, 바로 뒤에 라멕의 칼 노래(23-24절)가 이어져 문명 발전과 폭력의 증폭을 대비시킵니다.', refs: '창 4:17-24', src: '이음성경 지식 팩' },
      G4_BG45: { type: '본문 이해', title: '셋 — 대신 주신 씨', conf: { 본문: 'A' }, body: "하와는 셋을 낳으며 '하나님이 내게 가인이 죽인 아벨 대신에 다른 씨를 주셨다'고 고백합니다. 4:26의 '그때에 사람들이 비로소 여호와의 이름을 불렀더라'는 공동 예배의 첫 기록입니다.", refs: '창 4:25-26', src: '이음성경 지식 팩' },
      G4_ORIG26: { type: '원어·신학', title: '창세기 4:26 히브리어 — 이름을 부르기 시작함', conf: { 본문: 'A', 해석: 'B' }, line: 'אָז הוּחַל לִקְרֹא בְּשֵׁם יְהוָה', translit: '아즈 후할 리크로 브셈 예호와', words: [['הוּחַל', '후할', '시작되었다', '수동형 — 공동체적 예배의 시작'], ['לִקְרֹא', '리크로', '부르다', '예배·기도·선포를 포괄하는 단어'], ['בְּשֵׁם', '브셈', '이름으로', "11장 바벨의 '우리 이름을 내자'와 대비되는 표현"]], refs: '창 4:26', src: 'MASORETIC TEXT' },
    },
  },
  'GEN.5': {
    pack_id: 'PACK.GEN.005',
    book_id: 'GEN',
    chapter: 5,
    units: {
      '1': ['아담의 계보 — 두 번째 내력', ['G5_BG', 'G5_CHART'], 0],
      '2': ['아담의 계보 — 두 번째 내력', ['G5_BG', 'G5_CHART'], 0],
      '3': ['아담의 계보 — 두 번째 내력', ['G5_BG', 'G5_CHART'], 0],
      '4': ['아담의 계보 — 두 번째 내력', ['G5_BG', 'G5_CHART'], 0],
      '5': ['아담의 계보 — 두 번째 내력', ['G5_BG', 'G5_CHART'], 0],
      '21': ['에녹 — 하나님과 동행하다 옮겨진 자', ['G5_ENOCH', 'G5_CHART'], 6],
      '22': ['에녹 — 하나님과 동행하다 옮겨진 자', ['G5_ENOCH', 'G5_CHART'], 6],
      '23': ['에녹 — 하나님과 동행하다 옮겨진 자', ['G5_ENOCH', 'G5_CHART'], 6],
      '24': ['에녹 — 하나님과 동행하다 옮겨진 자', ['G5_ENOCH', 'G5_CHART'], 6],
      '25': ['므두셀라 — 가장 오래 산 사람', ['G5_CHART'], 7],
      '26': ['므두셀라 — 가장 오래 산 사람', ['G5_CHART'], 7],
      '27': ['므두셀라 — 가장 오래 산 사람', ['G5_CHART'], 7],
      '28': ['노아 — 안위를 주는 이름', ['G5_NOAH', 'G5_CHART'], 9],
      '29': ['노아 — 안위를 주는 이름', ['G5_NOAH', 'G5_CHART'], 9],
      '30': ['노아 — 안위를 주는 이름', ['G5_NOAH', 'G5_CHART'], 9],
      '31': ['노아 — 안위를 주는 이름', ['G5_NOAH', 'G5_CHART'], 9],
      '32': ['노아 — 셈·함·야벳', ['G5_NOAH', 'G5_CHART'], 9],
    },
    assets: {
      G5_BG: { type: '본문 이해', title: "아담의 계보 — '죽었더라'의 반복 구조", conf: { 본문: 'A', 해석: 'B' }, body: "5장은 '아담의 계보를 적은 책'(톨레도트)으로 시작하여 10세대 목록을 기록합니다. '몇 세에 아들을 낳고, 그 후 수백 년을 지내며, … 죽었더라'는 반복이 창 3장의 죽음 선고를 실감하게 합니다.", refs: '창 5:1-20', src: '이음성경 지식 팩' },
      G5_CHART: { type: '도표·연표', title: '아담→노아 족보 연대표 (마소라 사본 기준)', conf: { 본문: 'A', 사본: 'B' }, chart: true, head: ['세대', '이름', '아들 낳은 나이', '총 수명', '구절'], rows: [['1', '아담', '130세 (셋)', '930세', '5:3-5'], ['2', '셋', '105세 (에노스)', '912세', '5:6-8'], ['3', '에노스', '90세 (게난)', '905세', '5:9-11'], ['4', '게난', '70세 (마할랄렐)', '910세', '5:12-14'], ['5', '마할랄렐', '65세 (야렛)', '895세', '5:15-17'], ['6', '야렛', '162세 (에녹)', '962세', '5:18-20'], ['7', '에녹', '65세 (므두셀라)', '365세 — 죽음 기록 없음', '5:21-24'], ['8', '므두셀라', '187세 (라멕)', '969세', '5:25-27'], ['9', '라멕', '182세 (노아)', '777세', '5:28-31'], ['10', '노아', '500세 (셈·함·야벳)', '홍수 시 600세 (총 950세)', '5:32']], refs: '창 5:3-32', src: 'MASORETIC TEXT 기준' },
      G5_ENOCH: { type: '본문 이해', title: '에녹 — 죽음 기록이 없는 유일한 7대손', conf: { 본문: 'A', 해석: 'C' }, body: "에녹은 '하나님과 동행하더니'가 두 번 강조되고, '죽었더라' 대신 '하나님이 그를 데려가시므로(라카흐) 세상에 있지 아니하였더라'로 끝납니다.", refs: '창 5:21-24', src: '이음성경 지식 팩' },
      G5_NOAH: { type: '본문 이해', title: "노아 — '안위하리라'는 이름", conf: { 본문: 'A' }, body: "라멕은 아들의 이름을 '노아'(누아흐)라 하며 '여호와께서 땅을 저주하시므로 수고롭게 일하는 우리를 이 아들이 안위(나함)하리라'고 말합니다.", refs: '창 5:28-32', src: '이음성경 지식 팩' },
    },
  },
  'GEN.6': {
    pack_id: 'PACK.GEN.006',
    book_id: 'GEN',
    chapter: 6,
    units: {
      '1': ['네피림 — 고대의 용사들', ['G6_BG_N'], null],
      '4': ['네피림 — 고대의 용사들', ['G6_BG_N'], null],
      '5': ['마음의 계획이 항상 악함 — 창조의 슬픔', ['G6_BG_E', 'G6_ORIG8'], null],
      '6': ['마음의 계획이 항상 악함 — 창조의 슬픔', ['G6_BG_E', 'G6_ORIG8'], null],
      '8': ['그러나 노아는 여호와께 은혜를 입었더라', ['G6_BG_E', 'G6_ORIG8'], null],
      '14': ['방주의 규격 — 고페르 나무와 역청', ['G6_CHART', 'G6_SYM_ARK'], 0],
      '15': ['방주의 규격 — 300×50×30 규빗', ['G6_CHART', 'G6_SYM_ARK'], 1],
      '16': ['방주의 규격 — 창과 삼층', ['G6_CHART', 'G6_SYM_ARK'], 4],
      '18': ['언약 — 홍수 서사의 첫 브리트', ['G6_BG_C'], null],
      '22': ['노아는 다 준행하였더라', ['G6_BG_C'], null],
    },
    assets: {
      G6_BG_N: { type: '본문 이해', title: '네피림 — 본문의 간결한 진술', conf: { 본문: 'A', 해석: 'C' }, body: "'하나님의 아들들'의 정체에 대해 셋의 경건한 후손, 타락한 천사, 고대 왕족 등 여러 해석이 병존합니다(해석 C). 본문은 6:5의 죄악 심화 앞에 이 배경을 배치합니다.", refs: '창 6:1-4', src: '이음성경 지식 팩' },
      G6_BG_E: { type: '본문 이해', title: '마음의 악함과 하나님의 한탄', conf: { 본문: 'A', 해석: 'B' }, body: "하나님이 지으신 땅과 생물을 쓸어버리겠다고 하시는 장면에서 '한탄하사 마음에 근심하시고'(나함)라는 인격적 표현이 쓰입니다.", refs: '창 6:5-12', src: '이음성경 지식 팩' },
      G6_ORIG8: { type: '원어·신학', title: '창세기 6:8 히브리어 — 은혜', conf: { 본문: 'A' }, line: 'וְנֹחַ מָצָא חֵן בְּעֵינֵי יְהוָה', translit: '브노아 마차 헨 브에이네 예호와', words: [['חֵן', '헨', '은혜', "성경에서 '은혜'라는 단어가 처음 등장하는 절"], ['מָצָא', '마차', '입었다 / 찾았다', '호의를 얻은 관계의 표현'], ['בְּעֵינֵי', '브에이네', '…의 눈앞에서', '인격적 호의의 관용구']], refs: '창 6:8', src: 'MASORETIC TEXT' },
      G6_CHART: { type: '도표·연표', title: '방주의 규격 — 본문 기록 정리', conf: { 본문: 'A', 단위: 'C' }, chart: true, head: ['항목', '본문 기록', '참고 (유력 설)', '구절'], rows: [['재료', '고페르 나무로 만들고 안팎에 역청을 칠함', '고페르 나무의 수종은 미확정(C)', '6:14'], ['길이', '300 규빗', '약 45cm 기준 ≈ 135m', '6:15'], ['너비', '50 규빗', '약 22.5m', '6:15'], ['높이', '30 규빗', '약 13.5m', '6:15'], ['창과 층', '위에서부터 한 규빗에 내고 상·중·하 삼층으로 구성', '환기·채광용 상부 개구부 설 유력', '6:16']], refs: '창 6:14-16', src: '이음성경 지식 팩' },
      G6_SYM_ARK: { type: '이미지', title: '방주 — 테바(구원의 궤)', symbols: [['ic-ark', '방주'], ['ic-water', '홍수의 물']], conf: { 본문: 'A' }, cap: "'테바'는 모세의 갈대 상자(출 2:3)와 같은 단어 — 노나 돛 없이 물 위에서 보존되는 궤.", refs: '창 6:14-16', src: '자체 제작 SVG 심볼' },
      G6_BG_C: { type: '본문 이해', title: "언약 — 성경 최초의 '브리트'", conf: { 본문: 'A', 해석: 'B' }, body: "'내가 너와 내 언약을 세우리니'(6:18)에서 '언약'(브리트)이 성경에서 처음 등장합니다. 6:22 '노아가 그와 같이 하여 하나님이 자기에게 명하신 대로 다 준행하였더라'로 마무리됩니다.", refs: '창 6:17-22', src: '이음성경 지식 팩' },
    },
  },
  'GEN.7': {
    pack_id: 'PACK.GEN.007',
    book_id: 'GEN',
    chapter: 7,
    units: {
      '1': ['일곱씩과 둘씩 — 정결의 구분', ['G7_BG'], null],
      '6': ['홍수의 연대 — 둘째 달 열이렛날', ['G7_CHART'], 0],
      '11': ['홍수의 시작 — 큰 깊음의 샘과 하늘의 창', ['G7_CHART'], 0],
      '16': ['여호와께서 그를 들여보내고 문을 닫으시니라', ['G7_BG', 'G7_CHART'], null],
      '17': ['사십일 — 땅에 창일한 물', ['G7_CHART'], 1],
      '24': ['백오십일 — 물이 땅에 넘침', ['G7_CHART'], 2],
    },
    assets: {
      G7_BG: { type: '본문 이해', title: '일곱씩과 둘씩 — 정결 구분과 닫힌 문', conf: { 본문: 'A', 해석: 'B' }, body: "7:2은 정결한 짐승은 암수 일곱씩, 부정한 것은 암수 둘씩 들이라고 명합니다. 7:16 '여호와께서 그를 위하여 문을 닫으시니라'는 구원의 보호를 상징합니다.", refs: '창 7:1-16', src: '이음성경 지식 팩' },
      G7_CHART: { type: '도표·연표', title: '홍수의 연대표 — 날짜와 기간 기록', conf: { 본문: 'A', 해석: 'B' }, chart: true, head: ['시점·기간', '본문 기록', '비고', '구절'], rows: [['노아 600세 2월 17일', '큰 깊음의 샘이 터지고 하늘의 창문이 열림', '정확한 연월일이 기록된 사건', '7:11'], ['40일', '사십 주야를 비가 땅에 쏟아짐', '모세·예수의 40일과 호응하는 기간', '7:12,17'], ['150일', '물이 땅에 넘쳐 산들을 덮음', '5개월(30일 월력 기준)', '7:18-24']], refs: '창 7:6-24', src: '이음성경 지식 팩' },
    },
  },
  'GEN.8': {
    pack_id: 'PACK.GEN.008',
    book_id: 'GEN',
    chapter: 8,
    units: {
      '1': ['하나님이 노아를 기억하사', ['G8_BG'], null],
      '4': ['아라랏 산에 머문 방주', ['G8_CHART'], 0],
      '6': ['까마귀와 비둘기 — 마른 땅의 소식', ['G8_BG', 'G8_CHART'], 2],
      '13': ['601년 첫째 달 — 지면이 마름', ['G8_CHART'], 5],
      '20': ['제단과 향기로운 제물 — 하나님의 약속', ['G8_BG2'], null],
    },
    assets: {
      G8_BG: { type: '본문 이해', title: "'기억하사' — 언약 신실성의 전환점", conf: { 본문: 'A', 해석: 'B' }, body: "'하나님이 노아를 기억하사'(자카르)는 잊었다가 떠올렸다는 뜻이 아니라 언약의 은혜를 개시하시는 표현입니다. 하나님이 바람(루아흐)을 불게 하시어 물이 줄어드는 모습은 창 1:2의 새 창조 이미지를 되살립니다.", refs: '창 8:1-12', src: '이음성경 지식 팩' },
      G8_CHART: { type: '도표·연표', title: '물이 마르는 연대표 — 아라랏산에서 하선까지', conf: { 본문: 'A' }, chart: true, head: ['시점', '본문 기록', '비고', '구절'], rows: [['7월 17일', '방주가 아라랏 산에 머묾', '우라르투(아르메니아 고원) 일대', '8:4'], ['10월 1일', '산들의 봉우리가 보임', '노아 600년', '8:5'], ['40일 후', '창문을 열고 까마귀를 내보냄', '까마귀는 왕래함', '8:6-7'], ['7일 간격', '비둘기를 보내 감람나무 새 잎사귀를 물고 옴', '7일 주기의 확인', '8:8-11'], ['또 7일 후', '비둘기가 다시 돌아오지 않음', '땅이 마름을 확인', '8:12'], ['601년 1월 1일', '지면에서 물이 걷힘', '방주 뚜껑을 열어 확인', '8:13'], ['601년 2월 27일', '땅이 다 마름 — 방주에서 나옴', '총 약 1년 10일', '8:14-19']], refs: '창 8:4-19', src: '이음성경 지식 팩' },
      G8_BG2: { type: '본문 이해', title: "제단과 약속 — '다시는 저주하지 아니하리라'", conf: { 본문: 'A', 해석: 'B' }, body: "노아가 쌓은 제단과 번제에 하나님은 '다시는 사람으로 말미암아 땅을 저주하지 아니하리라'고 응답하시고 심음과 거둠, 추위와 더위, 낮과 밤의 순환을 약속하십니다.", refs: '창 8:15-22', src: '이음성경 지식 팩' },
    },
  },
  'GEN.9': {
    pack_id: 'PACK.GEN.009',
    book_id: 'GEN',
    chapter: 9,
    units: {
      '1': ['생육하고 번성하라 — 창 1장의 재위탁', ['G9_BG1'], null],
      '4': ['피 금령 — 생명은 피에 있다', ['G9_BG1'], null],
      '8': ['노아 언약 — 구름 속의 무지개', ['G9_CHART', 'G9_SYM_BOW', 'G9_ORIG13'], 3],
      '13': ['구름 속의 내 무지개', ['G9_CHART', 'G9_SYM_BOW', 'G9_ORIG13'], 3],
      '18': ['노아의 포도원과 가나안 저주', ['G9_BG2'], null],
    },
    assets: {
      G9_BG1: { type: '본문 이해', title: '재확인된 축복과 생명 존중 법령', conf: { 본문: 'A', 해석: 'B' }, body: "'생육하고 번성하여 땅에 충만하라'는 창 1:28의 축복이 홍수 후 다시 주어집니다. 육식이 허용되는 한편 피를 째로 먹는 것이 금지되며, 하나님의 형상으로 지음받은 사람의 생명을 해치는 자에 대한 엄중한 책임이 선포됩니다(9:6).", refs: '창 9:1-7', src: '이음성경 지식 팩' },
      G9_CHART: { type: '도표·연표', title: '노아 언약 구조 — 당사자·내용·표징', conf: { 본문: 'A' }, chart: true, head: ['항목', '본문 기록', '구절'], rows: [['당사자', '하나님 ↔ 노아와 아들들, 그리고 모든 생물', '9:8-10'], ['범위', '대대로 영원한 언약 (전 우주적 범위)', '9:12'], ['약속', "'다시는 모든 생물을 홍수로 멸하지 아니할 것'", '9:11,15'], ['표징', "'내가 내 무지개(활)를 구름 속에 두었나니'", '9:13']], refs: '창 9:8-17', src: '이음성경 지식 팩' },
      G9_SYM_BOW: { type: '이미지', title: '구름 속의 무지개(활)', symbols: [['ic-bow', '언약의 무지개'], ['ic-river', '질서 잡힌 물']], conf: { 본문: 'A' }, cap: '전쟁의 활을 구름 속에 내려놓으신 평화의 언약 표징.', refs: '창 9:13-16', src: '자체 제작 SVG 심볼' },
      G9_ORIG13: { type: '원어·신학', title: '창세기 9:13 히브리어 — 무지개/활', conf: { 본문: 'A', 해석: 'B' }, line: 'קַשְׁתִּי נָתַתִּי בֶּעָנָן וְהָיְתָה לְאוֹת בְּרִית', translit: '카쉬티 나타티 베아난 베하예타 레오트 브리트', words: [['קֶשֶׁת', '케셰트', '활 / 무지개', '무기인 활이 구름에 걸려 평화의 표징이 되는 대비'], ['נָתַתִּי', '나타티', '두었다', '하나님의 은혜로운 주권적 선언'], ['אוֹת', '오트', '표징', "창 1:14의 '표징'과 동일한 단어"]], refs: '창 9:13', src: 'MASORETIC TEXT' },
      G9_BG2: { type: '본문 이해', title: '노아의 포도원과 가나안 축복/저주 — 읽기 주의', conf: { 본문: 'A', 해석: 'C' }, body: '노아의 말에서 저주 대상은 가나안이지 함 전체나 특정 피부색·인종이 아닙니다. 후대 문맥(창 10:15-19)에서 가나안 족속과의 역사적 갈등 배경으로 이해됩니다.', refs: '창 9:18-29', src: '이음성경 지식 팩' },
    },
  },
  'GEN.10': {
    pack_id: 'PACK.GEN.010',
    book_id: 'GEN',
    chapter: 10,
    units: {
      '1': ['열방 족보 — 노아 아들들의 세계', ['G10_BG', 'G10_CHART'], 0],
      '5': ['야벳의 자손 — 해안 민족들', ['G10_CHART'], 0],
      '6': ['함의 자손 — 구스·애굽·가나안', ['G10_CHART'], 1],
      '8': ['니므롯 — 세상의 첫 용사', ['G10_NIM'], null],
      '21': ['셈의 자손 — 에벨의 자손', ['G10_CHART', 'G10_BG'], 2],
      '25': ['벨렉 — 세상이 나뉜 때', ['G10_BG'], null],
      '32': ['열방 족보 마침 — 땅에 나뉜 민족들', ['G10_BG'], null],
    },
    assets: {
      G10_BG: { type: '본문 이해', title: '열방 족보 — 70 민족의 세계 지도', conf: { 본문: 'A', 해석: 'B' }, body: "10장은 야벳·함·셈의 후손을 70개 민족으로 배치하여 온 인류가 한 조상에게서 갈라져 나왔음을 보여줍니다. '각각 그 언어와 종족과 나라대로'의 반복은 11장 바벨탑 사건과 짝을 이룹니다.", refs: '창 10:1-32', src: '이음성경 지식 팩' },
      G10_CHART: { type: '도표·연표', title: '열방 족보 3분파 — 지역과 대표 민족', conf: { 본문: 'A', 지리: 'B' }, chart: true, head: ['분파', '주요 후손', '대응 지역 (통설)', '확실도', '구절'], rows: [['야벳', '고멜·마곡·마대·야완·두발·메섹', '소아시아·에게해·이란 고원', 'B', '10:2-5'], ['함', '구스·미스라임(애굽)·붓·가나안', '나일·아프리카·가나안', 'B', '10:6-20'], ['셈', '엘람·앗수르·아르박삿·아람·에벨', '메소포타미아·아람·아라비아', 'B', '10:21-31'], ['특기', '에벨 — 히브리(이브리) 연관 설', '셈 계보의 핵심 인물', 'B', '10:21,24-25']], refs: '창 10:2-31', src: '이음성경 지식 팩' },
      G10_NIM: { type: '본문 이해', title: '니므롯 — 첫 용사와 바벨의 시작', conf: { 본문: 'A', 해석: 'C' }, body: '함 계보 가운데 니므롯은 영웅이자 바벨·에렉·악갓 등 시날 땅의 도시를 세운 인물로 서사됩니다. 이는 11장 바벨탑 사건의 역사적 무대를 소개합니다.', refs: '창 10:8-12', src: '이음성경 지식 팩' },
    },
  },
  'GEN.11': {
    pack_id: 'PACK.GEN.011',
    book_id: 'GEN',
    chapter: 11,
    units: {
      '1': ['바벨 — 온 땅의 하나의 언어', ['G11_BG', 'G11_SYM_TOWER', 'G11_ORIG4'], null],
      '4': ['우리의 이름을 내고 흩어짐을 면하자', ['G11_BG', 'G11_SYM_TOWER', 'G11_ORIG4'], null],
      '9': ['여호와께서 온 땅의 언어를 혼잡하게 하심', ['G11_BG', 'G11_SYM_TOWER', 'G11_ORIG4'], null],
      '10': ['셈의 족보 — 급감하는 수명 곡선', ['G11_CHART'], 0],
      '27': ['데라의 족보 — 아브람을 향한 준비', ['G11_BG2'], null],
      '31': ['갈대아 우르에서 하란까지', ['G11_BG2'], null],
    },
    assets: {
      G11_BG: { type: '본문 이해', title: '바벨 — 스스로 이름을 내려는 시도와 언어의 혼잡', conf: { 본문: 'A', 해석: 'B' }, body: "사람들은 벽돌과 역청으로 '탑 꼭대기를 하늘에 닿게' 쌓으며 '우리 이름을 내고 온 지면에 흩어짐을 면하자'고 합니다. '바벨'과 히브리어 '혼잡하게 하다'(발랄)의 언어유희가 핵심입니다.", refs: '창 11:1-9', src: '이음성경 지식 팩' },
      G11_SYM_TOWER: { type: '이미지', title: '바벨탑 — 쌓아 올린 탑', symbols: [['ic-tower', '바벨탑'], ['ic-offering', '벽돌·역청']], conf: { 본문: 'A' }, cap: "'우리 이름을 내자'(11:4) — 창 12:2의 '네 이름을 창대하게 하리라'와 정면으로 대비됩니다.", refs: '창 11:1-9', src: '자체 제작 SVG 심볼' },
      G11_ORIG4: { type: '원어·신학', title: '창세기 11:4 히브리어 — 이름', conf: { 본문: 'A', 해석: 'B' }, line: 'וְנַעֲשֶׂה־לָּנוּ שֵׁם פֶּן־נָפוּץ עַל־פְּנֵי כָל־הָאָרֶץ', translit: '브나아세라누 셈 펜 나푸츠 알 프네 콜 하아레츠', words: [['שֵׁם', '셈', '이름', "11장의 '우리 이름을 내자' ↔ 12:2 '네 이름을 창대하게 하리라'"], ['פֶּן־נָפוּץ', '펜 나푸츠', '흩어짐을 면하자', '땅에 충만하라는 창조 명령에 대한 저항']], refs: '창 11:4', src: 'MASORETIC TEXT' },
      G11_CHART: { type: '도표·연표', title: '셈→데라 족보 — 수명 변화표', conf: { 본문: 'A', 사본: 'C' }, chart: true, head: ['세대', '이름', '아들 낳은 나이', '총 수명', '구절'], rows: [['1', '셈', '100세 (아르박삿)', '600세', '11:10-11'], ['2', '아르박삿', '35세 (셀라)', '438세', '11:12-13'], ['3', '셀라', '30세 (에벨)', '433세', '11:14-15'], ['4', '에벨', '34세 (벨렉)', '464세', '11:16-17'], ['5', '벨렉', '30세 (르우)', '239세', '11:18-19'], ['6', '르우', '32세 (스룩)', '239세', '11:20-21'], ['7', '스룩', '30세 (나홀)', '230세', '11:22-23'], ['8', '나홀', '29세 (데라)', '148세', '11:24-25'], ['9', '데라', '70세 (아브람·나홀·하란)', '205세 — 하란에서 죽음', '11:26,32']], refs: '창 11:10-32', src: 'MASORETIC TEXT 기준' },
      G11_BG2: { type: '본문 이해', title: '데라의 족보 — 우르와 하란, 그리고 사래의 불임', conf: { 본문: 'A', 지리: 'B' }, body: "데라는 갈대아 우르를 떠나 가나안으로 가려다가 하란에 머무릅니다. '사래는 임신하지 못하므로 자식이 없었더라'(11:30)는 진술이 12장 자손 언약의 극적 배경을 이룹니다.", refs: '창 11:27-32', src: '이음성경 지식 팩' },
    },
  },
  'GEN.12': {
    pack_id: 'PACK.GEN.012',
    book_id: 'GEN',
    chapter: 12,
    units: {
      '1': ['아브람의 부름과 출발', ['G12_MAP', 'G12_STOPS', 'G12_BG'], null],
      '2': ['아브람의 부름과 출발', ['G12_MAP', 'G12_STOPS', 'G12_BG'], null],
      '3': ['아브람의 부름과 출발', ['G12_MAP', 'G12_STOPS', 'G12_BG'], null],
      '4': ['아브람의 부름과 출발', ['G12_MAP', 'G12_STOPS', 'G12_BG'], 0],
      '5': ['가나안 입국 — 세겜', ['G12_MAP', 'G12_STOPS', 'G12_BG'], 2],
      '6': ['가나안 입국 — 세겜', ['G12_MAP', 'G12_STOPS', 'G12_BG'], 2],
      '7': ['가나안 입국 — 세겜', ['G12_MAP', 'G12_STOPS', 'G12_BG'], 2],
      '8': ['벧엘 — 제단과 기도', ['G12_MAP', 'G12_STOPS', 'G12_BG'], 3],
      '9': ['네게브를 거쳐 애굽으로', ['G12_MAP', 'G12_STOPS', 'G12_BG2'], 4],
      '10': ['네게브를 거쳐 애굽으로', ['G12_MAP', 'G12_STOPS', 'G12_BG2'], 4],
      '11': ['애굽 거류 사건', ['G12_BG2'], null],
      '12': ['애굽 거류 사건', ['G12_BG2'], null],
      '13': ['애굽 거류 사건', ['G12_BG2'], null],
      '14': ['애굽 거류 사건', ['G12_BG2'], null],
      '15': ['애굽 거류 사건', ['G12_BG2'], null],
      '16': ['애굽 거류 사건', ['G12_BG2'], null],
      '17': ['애굽 거류 사건', ['G12_BG2'], null],
      '18': ['애굽 거류 사건', ['G12_BG2'], null],
      '19': ['애굽 거류 사건', ['G12_BG2'], null],
      '20': ['애굽 거류 사건', ['G12_BG2'], null],
    },
    assets: {
      G12_BG: { type: '본문 이해', title: '아브람의 부름과 첫 가나안 정착', conf: { 본문: 'A', 해석: 'B' }, body: "하나님은 아브람에게 '너의 고향과 친척과 아버지의 집을 떠나'라는 부름으로 시작합니다(12:1). 아브람은 하란에서 출발해 가나안에 이르렀고, 세겜(모레 상수리나무)에서 첫 제단을 쌓고, 벧엘(아이 서편)에서 두 번째 제단을 쌓아 여호와의 이름을 불렀습니다(12:6-8).", refs: '창 12:1-9', src: '이음성경 지식 팩' },
      G12_BG2: { type: '본문 이해', title: '기근과 애굽으로 내려감', conf: { 본문: 'A' }, body: '그 땅에 기근이 심하여 아브람은 애굽으로 내려갑니다(12:10). 애굽 거류지의 세부 지명은 본문에 기록되지 않아 지도에서 점선 원으로 표기합니다. 귀환은 네게브를 거쳐 원래 장막 쳤던 벧엘로 돌아오는 길이었습니다(13:1-3).', refs: '창 12:10-20 · 13:1-3', src: '이음성경 지식 팩' },
      G12_STOPS: {
        type: '도표·연표',
        title: '이동 경유지 — 아브라함의 첫 가나안 정착',
        conf: { 본문: 'A', 경로: 'B(선형 추정)' },
        chart: true,
        head: ['순서', '거류지·지역', '근거 구절', '비고'],
        rows: [
          ['1', '우르 (갈대아의 우르)', '창 11:31', '출발지 — 남부 메소포타미아 설 유력'],
          ['2', '하란', '창 11:31-32', '데라 가문의 거류지 — 유프라테스 상류'],
          ['3', '세겜 (모레 상수리나무)', '창 12:6-7', '가나안 입국 — 최초의 제단 건립'],
          ['4', '벧엘 (아이 서편)', '창 12:8', '제단과 기도 — 남쪽으로 계속 이동'],
          ['5', '네게브 → 애굽', '창 12:9-10', '기근으로 애굽 체류 — 거류지명 미기록'],
          ['귀환', '애굽 → 네게브 → 벧엘', '창 13:1-3', '원래 장막 쳤던 벧엘로 돌아옴'],
          ['6', '헤브론 (마므레)', '창 13:18', '장막을 옮겨 거류 — 이후의 주 거류지'],
        ],
        refs: '창 11:31~13:18',
        src: '이음성경 지식 팩',
      },
      G12_MAP: G12_MAP_ASSET,
    },
  },
  'GEN.13': {
    pack_id: 'PACK.GEN.013',
    book_id: 'GEN',
    chapter: 13,
    units: {
      '1': ['애굽에서의 귀환', ['G12_MAP', 'G13_BG'], 5],
      '2': ['애굽에서의 귀환', ['G12_MAP', 'G13_BG'], 5],
      '3': ['애굽에서의 귀환', ['G12_MAP', 'G13_BG'], 5],
      '4': ['애굽에서의 귀환', ['G12_MAP', 'G13_BG'], 5],
      '18': ['헤브론 정착', ['G12_MAP', 'G13_BG'], 6],
    },
    assets: {
      G12_MAP: G12_MAP_ASSET,
      G13_BG: {
        type: '본문 이해',
        title: '귀환과 헤브론 정착',
        conf: { 본문: 'A' },
        body: '아브람은 애굽에서 네게브로 올라와 벧엘(처음 장막 쳤던 곳)로 돌아와 옛 제단에서 다시 여호와의 이름을 불렀고(13:1-4), 롯과 헤어진 후 하나님의 재약속을 받아 헤브론(마므레 상수리 수풀)으로 옮겨 제단을 쌓았습니다(13:14-18).',
        refs: '창 13:1-18',
        src: '이음성경 지식 팩',
      },
    },
  },
};
