import { useEffect, useMemo, useState } from 'react';
import { MapPin, Users, X } from 'lucide-react';
import { Bibleinfo, BOOK_ID_BY_FULL } from '../data/bibleInfo';
import type { IeumPack } from '../types/bible';
import type {
  SharedPackRegistry,
  UnifiedAsset,
  UnifiedChapterPack,
  UnifiedEntity,
} from '../utils/packLoader';
import { sanitizeRichHtml, sanitizeSvg } from '../utils/textRender';
import { AtlasMap } from './AtlasMap';
import { FigureCard } from './FigureCard';
import { GenealogyChart } from './GenealogyChart';

const CONF_META: Record<string, { label: string; color: string }> = {
  A: { label: '본문 확인', color: '#4E7A5F' },
  B: { label: '통설 유력', color: '#567895' },
  C: { label: '해석 병존', color: '#A57E43' },
  D: { label: '미상 · 검토', color: '#8A8373' },
};

const CONF_AXIS_KO: Record<string, string> = {
  text: '본문',
  history: '역사',
  location: '지리',
  interpretation: '해석',
};

const CAT_COLOR: Record<string, string> = {
  '본문 이해': '#6D8B78',
  '지도·경로': '#658AA6',
  '이미지': '#927DA7',
  '도표·연표': '#B87555',
  '인물': '#B18C55',
  '지역': '#658AA6',
  '역사·문화': '#6D8B78',
  '원어·신학': '#927DA7',
  '인물·개념': '#B18C55',
};

const TAB_ORDER = [
  '본문 이해',
  '지도·경로',
  '이미지',
  '도표·연표',
  '인물',
  '지역',
  '역사·문화',
  '원어·신학',
  '인물·개념',
];

const KNOWN_SPRITE_IDS = new Set([
  'ic-light', 'ic-sun', 'ic-moon', 'ic-star', 'ic-sky', 'ic-water', 'ic-land',
  'ic-plant', 'ic-fish', 'ic-bird', 'ic-beast', 'ic-human', 'ic-rest', 'ic-tree',
  'ic-river', 'ic-serpent', 'ic-flame', 'ic-fire', 'ic-cloth', 'ic-ark', 'ic-bow',
  'ic-tower', 'ic-offering', 'ic-altar', 'ic-bread', 'ic-horn', 'ic-priest', 'ic-blood',
  'ic-tent', 'ic-sword', 'ic-scale', 'ic-field', 'ic-sheep', 'ic-dove', 'ic-incense',
  'ic-wheat', 'ic-oil', 'ic-goat', 'ic-idol', 'ic-torch', 'ic-crown', 'ic-trumpet',
  'ic-chariot', 'ic-stone', 'ic-harvest', 'ic-cloud', 'ic-wine', 'ic-bull', 'ic-booth',
  'ic-altar-broken', 'ic-razor',
]);

const ICON_ALIAS: Record<string, string> = {
  'ic-city-gate': 'ic-tower',
  'ic-gate': 'ic-tower',
  'ic-pillar': 'ic-tower',
  'ic-tear': 'ic-water',
  'ic-tentpeg': 'ic-tent',
  'ic-fleece': 'ic-sheep',
  'ic-jar': 'ic-oil',
  'ic-thorn': 'ic-plant',
  'ic-millstone': 'ic-stone',
  'ic-vine': 'ic-plant',
  'ic-vineyard': 'ic-field',
  'ic-lion': 'ic-beast',
  'ic-jawbone': 'ic-sword',
  'ic-fox': 'ic-beast',
  'ic-rope': 'ic-bow',
  'ic-deer': 'ic-beast',
  'ic-sheaf': 'ic-wheat',
  'ic-jubilee': 'ic-horn',
};

export function IeumSprite() {
  return (
    <svg id="ieum-sprite" className="hidden" aria-hidden="true">
      <symbol id="ic-light" viewBox="0 0 48 48">
        <g stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="24" cy="24" r="4.5" />
          <path d="M24 9v6M24 33v6M9 24h6M33 24h6M13.6 13.6l4.2 4.2M30.2 30.2l4.2 4.2M13.6 34.4l4.2-4.2M30.2 17.8l4.2-4.2" />
        </g>
      </symbol>
      <symbol id="ic-sun" viewBox="0 0 48 48">
        <g stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="24" cy="24" r="9" />
          <path d="M24 6.5v5M24 36.5v5M6.5 24h5M36.5 24h5M11.3 11.3l3.5 3.5M33.2 33.2l3.5 3.5M11.3 36.7l3.5-3.5M33.2 14.8l3.5-3.5" />
        </g>
        <circle cx="24" cy="24" r="2.6" fill="#B87555" stroke="none" />
      </symbol>
      <symbol id="ic-moon" viewBox="0 0 48 48">
        <path d="M30 7a17 17 0 1 0 11 22 15 15 0 0 1-11-22z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="35" cy="13" r="1.8" fill="#B87555" />
      </symbol>
      <symbol id="ic-star" viewBox="0 0 48 48">
        <path d="M22 13l2.4 7.6L32 23l-7.6 2.4L22 33l-2.4-7.6L12 23l7.6-2.4z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="34" cy="11" r="1.8" fill="#B87555" />
      </symbol>
      <symbol id="ic-sky" viewBox="0 0 48 48">
        <path d="M9 34a15 15 0 0 1 30 0M5 34h38" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M17 24c1.6-2.2 4.4-2.2 6 0M25 24c1.6-2.2 4.4-2.2 6 0" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-water" viewBox="0 0 48 48">
        <path d="M7 21c4.2-4.5 8.3-4.5 12.5 0s8.3 4.5 12.5 0 8.3-4.5 12.5 0" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M7 30c4.2-4.5 8.3-4.5 12.5 0s8.3 4.5 12.5 0 8.3-4.5 12.5 0" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-land" viewBox="0 0 48 48">
        <path d="M6 35h36M10 35c0-8 6.5-13 14-13s14 5 14 13" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M24 22v-6" stroke="#B87555" fill="none" strokeWidth="2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-plant" viewBox="0 0 48 48">
        <path d="M24 40V22M24 30c-7.5 0-11.5-4.5-11.5-12 7.5 0 11.5 4.5 11.5 12zM16 40h16" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M24 26c7.5 0 11.5-4.5 11.5-12-7.5 0-11.5 4.5-11.5 12z" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </symbol>
      <symbol id="ic-fish" viewBox="0 0 48 48">
        <path d="M7 24c6-7 13-10 20-8 4 1 7 4 9 8-2 4-5 7-9 8-7 2-14-1-20-8zM36 24l8-6-2.5 6 2.5 6z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="15" cy="22" r="1.4" fill="currentColor" />
      </symbol>
      <symbol id="ic-bird" viewBox="0 0 48 48">
        <path d="M14 31c0-6.5 5-11 11.5-11 4.5 0 7.5 2 9.5 5.5L41 26l-6 2.5C34 34 29 38 23 38c-5.5 0-9-2.5-9-7zM21 38v4M28 37v5" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </symbol>
      <symbol id="ic-dove" viewBox="0 0 48 48">
        <path d="M10 30c4-10 12-14 20-10l8-4-4 8c2 5-3 12-12 12-5 0-9-2-12-6z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M20 22c-3-5-7-8-11-9" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-beast" viewBox="0 0 48 48">
        <path d="M9 30c0-5 5-8 12-8h7c4.5 0 7.5 2 8.5 5.5l5.5 1.5-4 3.5h-4M13 32v8M26 33v8" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </symbol>
      <symbol id="ic-sheep" viewBox="0 0 48 48">
        <path d="M14 28a6 6 0 0 1 2-11 7 7 0 0 1 13-1 6 6 0 0 1 6 10v4H14v-2zM17 30v8M31 30v8" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="38" cy="23" r="3" stroke="#B87555" fill="none" strokeWidth="2" />
      </symbol>
      <symbol id="ic-goat" viewBox="0 0 48 48">
        <path d="M12 28c0-5 5-8 13-8h7l6-4-2 6 3 4-5 2v10M16 30v8M28 30v8" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M33 17c1-4 4-6 7-6" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-bull" viewBox="0 0 48 48">
        <path d="M10 30c0-6 5-10 14-10h8l5 5-3 5h-4M14 30v9M28 30v9" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M32 18c2-4 5-5 8-3" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-human" viewBox="0 0 48 48">
        <circle cx="24" cy="12.5" r="5" stroke="currentColor" fill="none" strokeWidth="2.2" />
        <path d="M24 18v13M14.5 24l9.5-3 9.5 3M24 31l-6.5 10M24 31l6.5 10" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-priest" viewBox="0 0 48 48">
        <circle cx="24" cy="12" r="4.5" stroke="currentColor" fill="none" strokeWidth="2.2" />
        <path d="M15 40l3-21h12l3 21H15z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <rect x="20" y="23" width="8" height="7" stroke="#B87555" fill="none" strokeWidth="2" />
      </symbol>
      <symbol id="ic-rest" viewBox="0 0 48 48">
        <circle cx="24" cy="24" r="12" stroke="currentColor" fill="none" strokeWidth="2.2" />
        <path d="M24 6v4M24 38v4M6 24h4M38 24h4" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="24" cy="24" r="3.2" fill="#B87555" />
      </symbol>
      <symbol id="ic-tree" viewBox="0 0 48 48">
        <path d="M24 42V20M24 28c-6-1-10-5.5-10-11 4.5 0 8 2.5 10 6 2-3.5 5.5-6 10-6 0 5.5-4 10-10 11zM17 42h14" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="29" cy="10.5" r="2.4" fill="#B87555" />
      </symbol>
      <symbol id="ic-river" viewBox="0 0 48 48">
        <path d="M14 6c7 6-7 12 0 18s-7 12 0 18" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M34 6c-7 6 7 12 0 18s7 12 0 18" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-serpent" viewBox="0 0 48 48">
        <path d="M9 39c9 4 13-3 8-7s3-9 9-6 11-2 6-7-1-8 5-8" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="39" cy="10" r="1.7" fill="#B87555" />
      </symbol>
      <symbol id="ic-flame" viewBox="0 0 48 48">
        <path d="M24 7c6.5 7.5 11 13 11 20a11 11 0 0 1-22 0c0-7 4.5-12.5 11-20z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M24 23c3 3.5 5 6.2 5 9.3a5 5 0 0 1-10 0c0-3.1 2-5.8 5-9.3z" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
      </symbol>
      <symbol id="ic-fire" viewBox="0 0 48 48">
        <path d="M24 7c6.5 7.5 11 13 11 20a11 11 0 0 1-22 0c0-7 4.5-12.5 11-20z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M24 23c3 3.5 5 6.2 5 9.3a5 5 0 0 1-10 0c0-3.1 2-5.8 5-9.3z" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
      </symbol>
      <symbol id="ic-cloth" viewBox="0 0 48 48">
        <path d="M15 40V17c0-5.5 4-9.5 9-9.5s9 4 9 9.5v23M15 17h18M15 40h18" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-ark" viewBox="0 0 48 48">
        <path d="M8 30h32c-1.5 6-8 10-16 10S9.5 36 8 30zM14 30v-7h14v7M20 23v-6h8v6" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M4 42c4-2 8-2 12 0s8 2 12 0 8-2 12 0" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-bow" viewBox="0 0 48 48">
        <path d="M8 34a16 16 0 0 1 32 0M5 34h38" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M15 34a9 9 0 0 1 18 0" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-tower" viewBox="0 0 48 48">
        <path d="M11 42h26M14 42v-8h20v8M17 34v-7h14v7M20 27v-6h8v6" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M24 21v-6" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-offering" viewBox="0 0 48 48">
        <path d="M10 28h28c-1 6-7 10-14 10s-13-4-14-10zM14 38h20" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M20 22c-2-3 2-5 0-8M28 22c-2-3 2-5 0-8" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-altar" viewBox="0 0 48 48">
        <path d="M10 22h28v16H10zM10 22l-2-5h4l2 5M38 22l2-5h-4l-2 5M7 38h34" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M24 16c2-3-2-5 0-8" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-bread" viewBox="0 0 48 48">
        <path d="M9 28c0-7 6-12 15-12s15 5 15 12v4H9v-4z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M18 19l3 6M25 18l3 6" stroke="#B87555" fill="none" strokeWidth="2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-horn" viewBox="0 0 48 48">
        <path d="M10 34c4-2 9-4 15-10 5-5 8-10 11-12l3 4c-3 4-7 10-12 14-6 5-11 7-15 8z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="37" cy="14" r="2.2" fill="#B87555" />
      </symbol>
      <symbol id="ic-trumpet" viewBox="0 0 48 48">
        <path d="M8 26l22-5 9-6v18l-9-6-22-1z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M39 17v14" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-blood" viewBox="0 0 48 48">
        <path d="M24 9c6 9 11 15 11 21a11 11 0 0 1-22 0c0-6 5-12 11-21z" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
      </symbol>
      <symbol id="ic-tent" viewBox="0 0 48 48">
        <path d="M6 38L24 10l18 28H6zM24 24v14" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M24 10v6" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-booth" viewBox="0 0 48 48">
        <path d="M10 38V18h28v20M8 18l16-8 16 8M18 38V26h12v12" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M14 14l4-4M34 14l-4-4" stroke="#B87555" fill="none" strokeWidth="2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-sword" viewBox="0 0 48 48">
        <path d="M38 10L16 32M12 28l8 8M14 34l-5 5" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M38 10l-8 2" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-scale" viewBox="0 0 48 48">
        <path d="M24 10v28M16 38h16M10 16h28M10 16l-4 10h8l-4-10zM38 16l-4 10h8l-4-10z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="24" cy="16" r="2.2" fill="#B87555" />
      </symbol>
      <symbol id="ic-field" viewBox="0 0 48 48">
        <path d="M6 36h36M10 36l6-16M24 36V18M38 36l-6-16M12 28h24" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="35" cy="12" r="3" fill="#B87555" />
      </symbol>
      <symbol id="ic-wheat" viewBox="0 0 48 48">
        <path d="M24 40V10M24 16l-6-4M24 22l-6-4M24 28l-6-4M24 16l6-4M24 22l6-4M24 28l6-4" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="24" cy="9" r="2" fill="#B87555" />
      </symbol>
      <symbol id="ic-harvest" viewBox="0 0 48 48">
        <path d="M18 40V14M24 40V10M30 40V14M14 28h20" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M12 32h24" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-oil" viewBox="0 0 48 48">
        <path d="M18 12h12l-2 7c5 3 7 8 7 13a11 11 0 0 1-22 0c0-5 2-10 7-13l-2-7z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="24" cy="30" r="2.6" fill="#B87555" />
      </symbol>
      <symbol id="ic-wine" viewBox="0 0 48 48">
        <path d="M16 10h16l-2 12a6 6 0 0 1-12 0l-2-12zM24 28v11M17 39h14" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M17 17h14" stroke="#B87555" fill="none" strokeWidth="2.2" />
      </symbol>
      <symbol id="ic-incense" viewBox="0 0 48 48">
        <path d="M14 30h20l-3 8H17l-3-8z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M20 24c-2-4 2-6 0-10M28 24c-2-4 2-6 0-10" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-crown" viewBox="0 0 48 48">
        <path d="M8 34L6 16l10 8 8-12 8 12 10-8-2 18H8z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="24" cy="11" r="2.2" fill="#B87555" />
      </symbol>
      <symbol id="ic-torch" viewBox="0 0 48 48">
        <path d="M20 22h8l-2 18h-4l-2-18z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M24 8c4 4 6 7 6 10a6 6 0 0 1-12 0c0-3 2-6 6-10z" stroke="#B87555" fill="none" strokeWidth="2.2" />
      </symbol>
      <symbol id="ic-stone" viewBox="0 0 48 48">
        <path d="M10 35l4-16 12-7 12 8 2 15H10z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
      </symbol>
      <symbol id="ic-cloud" viewBox="0 0 48 48">
        <path d="M14 34h21a7 7 0 0 0 1-14 10 10 0 0 0-19-2 8 8 0 0 0-3 16z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
      </symbol>
      <symbol id="ic-idol" viewBox="0 0 48 48">
        <path d="M18 12h12v10H18zM15 22h18l-2 16H17l-2-16zM12 38h24" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
      </symbol>
      <symbol id="ic-chariot" viewBox="0 0 48 48">
        <path d="M10 20h18v12H10zM28 28h12M19 32a7 7 0 1 0 0 .1z" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="19" cy="32" r="2" fill="#B87555" />
      </symbol>
      <symbol id="ic-altar-broken" viewBox="0 0 48 48">
        <path d="M8 26h13l2 12H8zM27 28h13v10H25zM18 16l6 8-4 4" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M22 12l4 10" stroke="#B87555" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </symbol>
      <symbol id="ic-razor" viewBox="0 0 48 48">
        <path d="M12 34l22-22 4 4-18 18-8 2zM12 34l18 4" stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="13" cy="34" r="2" fill="#B87555" />
      </symbol>
    </svg>
  );
}

import { BUILTIN_PACKS } from '../data/ieumPacks';

export function getPackFor(
  customPacks: Record<string, IeumPack>,
  bookIndex: number,
  chapIndex: number,
  unifiedPack?: UnifiedChapterPack | null
): IeumPack | UnifiedChapterPack | null {
  const fullName = Bibleinfo.getFullBookName(bookIndex);
  const id = BOOK_ID_BY_FULL[fullName];
  if (!id) return unifiedPack || null;
  const key = `${id}.${chapIndex + 1}`;
  const padded = `${id}.${String(chapIndex + 1).padStart(3, '0')}`;
  return (
    customPacks[key] ||
    customPacks[padded] ||
    unifiedPack ||
    BUILTIN_PACKS[key] ||
    BUILTIN_PACKS[padded] ||
    null
  );
}

const EMPTY_PACKS: Record<string, IeumPack> = {};

export interface KnowledgePanelProps {
  bookIndex: number;
  chapIndex: number;
  verseOneBased: number;
  packs?: Record<string, IeumPack>;
  unifiedPack?: UnifiedChapterPack | null;
  sharedRegistry?: SharedPackRegistry | null;
  isLoading?: boolean;
  compact?: boolean;
  onClose?: () => void;
}

interface KnowledgeSheetProps {
  open: boolean;
  bookIndex: number;
  chapIndex: number;
  verseOneBased: number;
  packs?: Record<string, IeumPack>;
  unifiedPack?: UnifiedChapterPack | null;
  sharedRegistry?: SharedPackRegistry | null;
  onClose: () => void;
}

type CardEntry =
  | { kind: 'asset'; tab: string; asset: UnifiedAsset }
  | { kind: 'entity'; tab: string; entity: UnifiedEntity };

export function KnowledgePanel({
  bookIndex,
  chapIndex,
  verseOneBased,
  packs = EMPTY_PACKS,
  unifiedPack,
  sharedRegistry,
  isLoading = false,
  compact = false,
  onClose,
}: KnowledgePanelProps) {
  const pack = useMemo(
    () => getPackFor(packs, bookIndex, chapIndex, unifiedPack),
    [packs, bookIndex, chapIndex, unifiedPack]
  );
  const unit = pack?.units?.[String(verseOneBased)] ?? null;
  const allEntities = sharedRegistry?.entities || {};

  const { order, groups } = useMemo(() => {
    const g: Record<string, CardEntry[]> = {};
    if (!pack || !unit) return { order: [] as string[], groups: g };

    const seenAssetIds = new Set<string>();
    const addEntry = (entry: CardEntry) => {
      if (!g[entry.tab]) g[entry.tab] = [];
      g[entry.tab].push(entry);
    };

    const resolveAsset = (aid: string): UnifiedAsset | null => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const local = (pack.assets as Record<string, any>)?.[aid];
      if (local) return { id: aid, ...local } as UnifiedAsset;
      const shared = sharedRegistry?.assets?.[aid];
      if (shared) return shared;
      return null;
    };

    const assetIds = Array.isArray(unit[1]) ? unit[1] : [];
    for (const aid of assetIds) {
      if (seenAssetIds.has(aid)) continue;
      seenAssetIds.add(aid);
      const a = resolveAsset(aid);
      if (!a) continue;

      let tab = a.category || a.type || '본문 이해';
      if (a.type === 'map' || a.map || a.svg) tab = '지도·경로';
      else if (a.type === 'figure' || a.type === 'symbols' || a.symbols) tab = '이미지';
      else if (a.type === 'chart' || a.chart) tab = '도표·연표';
      else if (a.type === 'line' || a.line) tab = '원어·신학';
      else if (a.type === 'chips' || a.chips) tab = '인물·개념';
      else if (!CAT_COLOR[tab]) tab = '본문 이해';

      addEntry({ kind: 'asset', tab, asset: a });
    }

    // Unified canonical entity cards (PERSON.*, PLACE.*, GROUP.*, OBJ.*)
    const entityIds: string[] = Array.isArray((unit as unknown[])[3])
      ? ((unit as unknown[])[3] as string[])
      : [];
    const seenEnt = new Set<string>();
    for (const eid of entityIds) {
      if (seenEnt.has(eid)) continue;
      seenEnt.add(eid);
      const ent = allEntities[eid];
      if (!ent) continue;
      const tab =
        ent.id.startsWith('PERSON.') || ent.id.startsWith('GROUP.')
          ? '인물'
          : ent.id.startsWith('PLACE.')
            ? '지역'
            : '역사·문화';
      addEntry({ kind: 'entity', tab, entity: ent });
    }

    const keys = Object.keys(g).sort((a, b) => {
      const ia = TAB_ORDER.indexOf(a);
      const ib = TAB_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    return { order: keys, groups: g };
  }, [pack, unit, sharedRegistry, allEntities]);

  const [activeTab, setActiveTab] = useState<string>('');
  const [selectedLocatorId, setSelectedLocatorId] = useState<string>('');

  useEffect(() => {
    setSelectedLocatorId('');
    if (order.length > 0 && !order.includes(activeTab)) {
      setActiveTab(order[0]);
    } else if (order.length === 0) {
      setActiveTab('');
    }
  }, [order, activeTab, verseOneBased, bookIndex, chapIndex]);

  if (!pack || !unit) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 p-6 text-center text-xs text-[var(--ink-soft)]">
        {isLoading ? (
          <p className="font-semibold text-[var(--gold)]">
            {Bibleinfo.getFullBookName(bookIndex)} {chapIndex + 1}장 성경배경 자료를 불러오는 중...
          </p>
        ) : (
          <>
            <p className="font-semibold text-[var(--navy)]">
              {Bibleinfo.getFullBookName(bookIndex)} {chapIndex + 1}장 {verseOneBased}절
            </p>
            <p>이 절에 등록된 성경배경 자료가 없습니다.</p>
          </>
        )}
      </div>
    );
  }

  const currentTab = order.includes(activeTab) ? activeTab : order[0] || '';
  const activeEntries = currentTab ? groups[currentTab] || [] : [];
  const hlNum = unit[2];

  const renderConfChip = (conf?: Record<string, string>) => {
    const vals = conf ? Object.values(conf) : [];
    const code = vals[0] || 'A';
    const meta = CONF_META[code] || CONF_META.D;
    return (
      <span
        className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold text-white"
        style={{ backgroundColor: meta.color }}
      >
        {code} · {meta.label}
      </span>
    );
  };

  const renderConfFoot = (conf?: Record<string, string>) => {
    if (!conf) return '본문 A';
    return Object.entries(conf)
      .map(([k, v]) => `${CONF_AXIS_KO[k] || k} ${v}`)
      .join(' · ');
  };

  const formatRefs = (refs: unknown): string => {
    if (Array.isArray(refs)) return refs.join(' · ');
    return typeof refs === 'string' ? refs : '';
  };

  const formatSrc = (src: unknown): string => {
    if (Array.isArray(src)) {
      return src.map((x) => (x && typeof x === 'object' && 'label' in x ? String(x.label) : String(x))).join(' · ');
    }
    return typeof src === 'string' ? src : '';
  };

  const renderAssetBody = (a: UnifiedAsset) => {
    // 1. Maps (locator, places, route, schematic, inline SVG)
    if (a.type === 'map' || a.map || (a.svg && typeof a.svg === 'string')) {
      return <AtlasMap asset={a} entities={allEntities} highlightStop={hlNum} />;
    }

    // 2. Precision Architectural / Artifact Figure (Kit §8)
    if (a.type === 'figure') {
      return <FigureCard asset={a} />;
    }

    // 3. Genealogy Chart (Kit §7-4)
    if (a.type === 'chart' && (a.chart_type === 'genealogy' || Array.isArray(a.nodes))) {
      return <GenealogyChart asset={a} />;
    }

    // 4. Standard Table Chart
    const head: string[] | undefined = a.columns || a.head;
    if ((a.type === 'chart' || a.chart) && head && Array.isArray(a.rows)) {
      return (
        <div className="space-y-2">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--navy)] text-left text-white">
                  {head.map((h, i) => (
                    <th key={i} className="px-2.5 py-2 font-bold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(a.rows as string[][]).map((row, ri) => (
                  <tr
                    key={ri}
                    className={`border-b border-[var(--line-soft)] ${
                      hlNum === ri ? 'bg-[var(--gold-soft)] font-semibold' : ''
                    }`}
                  >
                    {(Array.isArray(row) ? row : Object.values(row || {})).map((cell, ci) => (
                      <td
                        key={ci}
                        className={`px-2.5 py-2 align-top ${
                          ci === 0 ? 'font-bold text-[var(--navy)] whitespace-nowrap' : ''
                        }`}
                      >
                        {String(cell ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {a.note && (
            <p className="rounded-lg bg-[var(--paper)] px-3 py-2 text-xs text-[var(--ink-soft)]">
              {a.note}
            </p>
          )}
        </div>
      );
    }

    // 5. Symbols (line-art icons — supports both sprite ID strings AND custom inline SVG objects)
    if (a.type === 'symbols' || Array.isArray(a.symbols) || Array.isArray(a.items)) {
      const items: { symbol: unknown; label: string; meaning?: string }[] = Array.isArray(a.items)
        ? a.items
        : Array.isArray(a.symbols)
          ? a.symbols.map((s: [unknown, string]) => ({ symbol: s[0], label: s[1] }))
          : [];
      return (
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-2.5 py-1">
            {items.map((it, si) => {
              const inlineMarkup =
                it.symbol && typeof it.symbol === 'object' && 'markup' in it.symbol
                  ? sanitizeSvg(String((it.symbol as { markup?: string }).markup || ''))
                  : typeof it.symbol === 'string' && it.symbol.trim().startsWith('<svg')
                    ? sanitizeSvg(it.symbol)
                    : '';
              const mappedSym =
                typeof it.symbol === 'string' ? ICON_ALIAS[it.symbol] || it.symbol : '';
              const iconId = mappedSym && KNOWN_SPRITE_IDS.has(mappedSym) ? mappedSym : 'ic-star';
              return (
                <div
                  key={si}
                  className="inline-flex items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-xs"
                >
                  {inlineMarkup ? (
                    <div
                      className="h-9 w-9 shrink-0 [&>svg]:h-9 [&>svg]:w-9"
                      dangerouslySetInnerHTML={{ __html: inlineMarkup }}
                    />
                  ) : (
                    <svg className="h-8 w-8 shrink-0 text-[var(--navy)]" aria-hidden="true">
                      <use href={`#${iconId}`} />
                    </svg>
                  )}
                  <div>
                    <div className="font-bold text-[var(--navy)]">{it.label}</div>
                    {it.meaning && <div className="text-[11px] text-[var(--ink-soft)]">{it.meaning}</div>}
                  </div>
                </div>
              );
            })}
          </div>
          {(a.note || a.cap) && (
            <p className="text-[12.5px] leading-relaxed text-[var(--ink)]">{a.note || a.cap}</p>
          )}
        </div>
      );
    }

    // 6. Original Language Card (Hebrew / Aramaic / Greek)
    if (a.type === 'line' || a.line) {
      const origText = a.orig?.text || a.line || '';
      const translit = a.orig?.translit || a.translit || '';
      const gloss = a.orig?.gloss || '';
      const isGreek = a.lang === 'grc' || a.lang === 'greek';
      return (
        <div className="space-y-2.5">
          {origText && (
            <div
              className={`rounded-lg bg-[var(--paper)] px-3.5 py-2.5 text-xl leading-relaxed text-[var(--navy)] ${
                isGreek ? 'font-grk text-left' : 'font-heb text-right'
              }`}
              dir={isGreek ? 'ltr' : 'rtl'}
            >
              {origText}
            </div>
          )}
          {(translit || gloss) && (
            <div className="flex flex-wrap items-baseline gap-2 text-xs">
              {gloss && <span className="font-bold text-[var(--gold)]">{gloss}</span>}
              {translit && <span className="italic text-[var(--ink-soft)]">{translit}</span>}
            </div>
          )}
          {Array.isArray(a.words) && a.words.length > 0 && (
            <div className="space-y-1.5">
              {(a.words as [string, string, string, string][]).map(([hw, tr, gl, note], wi) => (
                <div key={wi} className="rounded-lg border border-[var(--line-soft)] bg-[#FDFBF7] px-3 py-2">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span
                      className={`text-base font-bold text-[var(--navy)] ${isGreek ? 'font-grk' : 'font-heb'}`}
                      dir={isGreek ? 'ltr' : 'rtl'}
                    >
                      {hw}
                    </span>
                    <span className="text-xs font-bold text-[var(--gold)]">{gl}</span>
                    <span className="text-xs text-[var(--ink-soft)]">{tr}</span>
                  </div>
                  {note && <p className="mt-1 text-xs text-[var(--ink)]">{note}</p>}
                </div>
              ))}
            </div>
          )}
          {a.explanation && (
            <p className="text-[13px] leading-relaxed text-[var(--ink)]">{a.explanation}</p>
          )}
        </div>
      );
    }

    // 7. Concept Chips
    if (a.type === 'chips' || Array.isArray(a.chips)) {
      const chips = Array.isArray(a.chips) ? a.chips : [];
      return (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2 py-1">
            {chips.map((c: unknown, ci: number) => {
              if (Array.isArray(c)) {
                const [code, label, orig, color] = c as [string, string, string, string];
                return (
                  <span
                    key={ci}
                    title={code}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--paper)] px-3 py-1 text-xs font-medium text-[var(--navy)]"
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color || '#B18C55' }} />
                    <span>{label}</span>
                    {orig && (
                      <span className="font-heb text-[13px] text-[var(--ink-soft)]" dir="rtl">
                        {orig}
                      </span>
                    )}
                  </span>
                );
              }
              const obj = c as {
                label?: string;
                title?: string;
                term?: string;
                gloss?: string;
                note?: string;
                text?: string;
                body?: string;
                summary?: string;
              };
              const chipTitle = obj.label || obj.title || obj.term || '';
              const chipDetail = [obj.gloss, obj.note || obj.text || obj.body || obj.summary]
                .filter(Boolean)
                .join(' · ');
              return (
                <div
                  key={ci}
                  className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-1.5 text-xs"
                >
                  <b className="text-[var(--navy)]">{chipTitle}</b>
                  {chipDetail && <span className="ml-1.5 text-[var(--ink-soft)]">— {chipDetail}</span>}
                </div>
              );
            })}
          </div>
          {a.note && <p className="text-xs text-[var(--ink-soft)]">{a.note}</p>}
        </div>
      );
    }

    // 8. Default Text / Commentary Card
    return (
      <div className="space-y-2 text-[13.5px] leading-relaxed text-[var(--ink)]">
        <div dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(a.body || a.explanation || '') }} />
        {a.interp && (
          <p className="rounded-lg bg-[#F4F0E4] px-3 py-2 text-xs text-[var(--ink-soft)]">
            <b className="text-[var(--theo)]">신학적 관점 표기:</b> {a.interp}
          </p>
        )}
      </div>
    );
  };

  const renderEntityCard = (ent: UnifiedEntity) => {
    const origObj = ent.orig as Record<string, string | undefined> | undefined;
    const greekWord = origObj?.greek || origObj?.grc || '';
    const semiticWord = origObj?.hebrew || origObj?.heb || origObj?.aramaic || origObj?.arc || '';
    const origWord = semiticWord || greekWord;
    const isGreekOrig = !semiticWord && Boolean(greekWord);
    const isPlace = ent.id.startsWith('PLACE.');
    const locAsset = isPlace && ent.map_ids?.[0] ? sharedRegistry?.assets?.[ent.map_ids[0]] : null;

    return (
      <article
        key={ent.id}
        className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-4 shadow-xs space-y-2.5"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line-soft)] pb-2">
          <div className="flex flex-wrap items-baseline gap-2 min-w-0">
            {isPlace ? (
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--blue)]" />
            ) : (
              <Users className="h-3.5 w-3.5 shrink-0 text-[var(--person)]" />
            )}
            <h4 className="text-[14px] font-bold text-[var(--navy)]">
              {ent.display_name || ent.name}
            </h4>
            {ent.aliases && ent.aliases.length > 0 && (
              <span className="text-[11px] text-[var(--ink-soft)]">
                ({ent.aliases.slice(0, 3).join(' · ')})
              </span>
            )}
            {origWord && (
              <span
                className={`text-[14px] text-[var(--navy)]/80 ${isGreekOrig ? 'font-grk' : 'font-heb'}`}
                dir={isGreekOrig ? 'ltr' : 'rtl'}
              >
                {origWord}
              </span>
            )}
            {ent.orig?.translit && (
              <span className="text-[11px] italic text-[var(--ink-soft)]">{ent.orig.translit}</span>
            )}
          </div>
          {renderConfChip(ent.confidence)}
        </div>

        {ent.note && <p className="text-[13px] leading-relaxed text-[var(--ink)]">{ent.note}</p>}

        {isPlace && ent.geo?.modern && (
          <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--ink-soft)]">
            <span className="rounded bg-[var(--paper)] px-2 py-0.5 font-medium text-[var(--navy)]">
              현대 위치: {ent.geo.modern}
            </span>
            {typeof ent.geo.lat === 'number' && typeof ent.geo.lon === 'number' && (
              <span className="font-mono text-[11px] tabular-nums">
                {ent.geo.lat.toFixed(3)}°N, {ent.geo.lon.toFixed(3)}°E
              </span>
            )}
          </div>
        )}

        {isPlace && locAsset && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setActiveTab('지도·경로')}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1 text-[11px] font-semibold text-[var(--blue)] hover:border-[var(--gold)]"
            >
              <MapPin className="h-3 w-3" /> 지도·경로 탭에서 위치도 보기
            </button>
          </div>
        )}

        {/* Person Genealogy & Anchor Links */}
        {ent.genealogy && (
          <div className="space-y-2 border-t border-[var(--line-soft)] pt-2">
            {ent.genealogy.anchor_links && ent.genealogy.anchor_links.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-[var(--gold)]">성경 핵심 인물(앵커) 연결</div>
                {ent.genealogy.anchor_links.map((al, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-[var(--line-soft)] bg-[var(--paper)] px-2.5 py-1.5 text-xs"
                  >
                    <div className="font-semibold text-[var(--navy)]">
                      ★ {al.anchor_name || al.anchor.replace('PERSON.', '')}
                      {al.summary ? ` — ${al.summary}` : ''}
                    </div>
                    {al.path && al.path.length > 1 && (
                      <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-[var(--ink-soft)]">
                        {al.path.map((step, si) => (
                          <span key={si} className="inline-flex items-center gap-1">
                            {si > 0 && <span className="text-[var(--gold)]">→</span>}
                            <span className="font-medium text-[var(--navy)]">{step.name}</span>
                            {step.rel && <span className="text-[10px]">({step.rel})</span>}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {ent.genealogy.relations && ent.genealogy.relations.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {ent.genealogy.relations.slice(0, 10).map((rel, ri) => (
                  <span
                    key={ri}
                    className="rounded-md border border-[var(--line-soft)] bg-[#FAF7EF] px-2 py-0.5 text-[var(--ink)]"
                  >
                    <b className="text-[var(--navy)]">{rel.name || rel.person?.replace('PERSON.', '')}</b>{' '}
                    <span className="text-[var(--ink-soft)]">({rel.type})</span>
                  </span>
                ))}
              </div>
            )}

            {ent.genealogy.note && (
              <p className="text-[11px] text-[var(--ink-soft)]">{ent.genealogy.note}</p>
            )}
          </div>
        )}

        <div className="text-[11px] text-[var(--ink-soft)]">
          통합 기준 엔티티 · 신뢰도: {renderConfFoot(ent.confidence)}
          {ent.refs && ent.refs.length > 0 && (
            <>
              {' · '}
              <span className="font-medium text-[var(--blue)]">
                주요 구절: {ent.refs.slice(0, 6).join(', ')}
                {ent.ref_count && ent.ref_count > 6 ? ` 외 ${ent.ref_count - 6}곳` : ''}
              </span>
            </>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        className={`flex shrink-0 items-center justify-between gap-2.5 border-b border-[var(--line-soft)] bg-[var(--paper)] ${
          compact ? 'px-3 py-2' : 'px-4 py-2.5'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <h3 className={`truncate font-bold text-[var(--navy)] ${compact ? 'text-[13px]' : 'text-sm'}`}>
            {Bibleinfo.getFullBookName(bookIndex)} {chapIndex + 1}장 {verseOneBased}절 — {unit[0]}
          </h3>
          <span className="shrink-0 rounded bg-[var(--night-2)] px-1.5 py-0.5 text-[10.5px] font-mono font-semibold text-[var(--ink-soft)] tabular-nums">
            {pack.pack_id.replace('PACK.', '')}.{verseOneBased}
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex shrink-0 items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--night-2)]"
          >
            <X className="h-3.5 w-3.5" /> 닫기
          </button>
        )}
      </div>

      <nav
        className={`flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--line-soft)] bg-[var(--night)] ${
          compact ? 'px-3 py-1.5' : 'px-4 py-2'
        }`}
      >
        {order.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveTab(cat)}
            className={`shrink-0 whitespace-nowrap rounded-lg font-semibold transition-colors ${
              compact ? 'px-2.5 py-1 text-[11.5px]' : 'px-3 py-1.5 text-xs'
            } ${
              currentTab === cat
                ? 'bg-[var(--navy)] text-white'
                : 'text-[var(--ink-soft)] hover:bg-[var(--card)] hover:text-[var(--ink)]'
            }`}
          >
            {cat}{' '}
            <span className={currentTab === cat ? 'text-white/75' : 'text-[var(--ink-soft)]/70'}>
              {groups[cat]?.length || 0}
            </span>
          </button>
        ))}
      </nav>

      <div className={`min-h-0 flex-1 overflow-y-auto ${compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3'}`}>
        {activeEntries.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--ink-soft)]">
            이 단락에는 등록된 자료 카드가 없습니다.
          </p>
        ) : (() => {
          // Smart Map Grouping: when 지도·경로 tab has 4+ locator maps, show overview/routes first + compact locator pill selector
          const isDenseMapTab =
            currentTab === '지도·경로' &&
            activeEntries.filter((e) => e.kind === 'asset' && e.asset.subtype === 'locator').length >= 4;

          const renderAssetCard = (entry: Extract<CardEntry, { kind: 'asset' }>, key: string) => (
            <article
              key={key}
              className={`rounded-xl border border-[var(--line)] bg-[var(--card)] shadow-xs ${
                compact ? 'p-3' : 'p-4'
              }`}
            >
              <div className="mb-3 flex items-center justify-between gap-3 border-b border-[var(--line-soft)] pb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: CAT_COLOR[entry.tab] || '#A9A18D' }}
                  />
                  <h4 className="truncate text-[14px] font-bold text-[var(--navy)]">
                    {entry.asset.title}
                  </h4>
                </div>
                {renderConfChip(entry.asset.confidence || entry.asset.conf)}
              </div>

              {renderAssetBody(entry.asset)}

              <div className="mt-3 text-[11.5px] text-[var(--ink-soft)]">
                신뢰도: {renderConfFoot(entry.asset.confidence || entry.asset.conf)}
                {formatRefs(entry.asset.refs) && (
                  <>
                    {' · '}
                    <span className="font-medium text-[var(--blue)]">
                      관련 구절: {formatRefs(entry.asset.refs)}
                    </span>
                  </>
                )}
                {formatSrc(entry.asset.sources || entry.asset.src) && (
                  <> · 출처: {formatSrc(entry.asset.sources || entry.asset.src)}</>
                )}
              </div>
            </article>
          );

          if (isDenseMapTab) {
            const primaryMaps = activeEntries.filter(
              (e): e is Extract<CardEntry, { kind: 'asset' }> =>
                e.kind === 'asset' && e.asset.subtype !== 'locator'
            );
            const locatorMaps = activeEntries.filter(
              (e): e is Extract<CardEntry, { kind: 'asset' }> =>
                e.kind === 'asset' && e.asset.subtype === 'locator'
            );
            const activeLoc =
              locatorMaps.find((l) => l.asset.id === selectedLocatorId) || locatorMaps[0];

            return (
              <>
                {primaryMaps.map((entry, idx) => renderAssetCard(entry, `${entry.asset.id}-${idx}`))}
                {locatorMaps.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-3">
                      <div className="mb-2 text-xs font-bold text-[var(--navy)]">
                        개별 지명 위치도 선택 ({locatorMaps.length}곳)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {locatorMaps.map((lm) => {
                          const on = lm.asset.id === activeLoc?.asset.id;
                          return (
                            <button
                              key={lm.asset.id}
                              type="button"
                              onClick={() => setSelectedLocatorId(lm.asset.id)}
                              className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                                on
                                  ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                                  : 'border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] hover:border-[var(--gold)]'
                              }`}
                            >
                              {lm.asset.title.replace(/의 (위치|범위)$/, '')}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {activeLoc && renderAssetCard(activeLoc, `loc-${activeLoc.asset.id}`)}
                  </div>
                )}
              </>
            );
          }

          return activeEntries.map((entry, idx) =>
            entry.kind === 'entity'
              ? renderEntityCard(entry.entity)
              : renderAssetCard(entry, `${entry.asset.id}-${idx}`)
          );
        })()}
      </div>
    </div>
  );
}

export function KnowledgeSheet({
  open,
  bookIndex,
  chapIndex,
  verseOneBased,
  packs = EMPTY_PACKS,
  unifiedPack,
  sharedRegistry,
  onClose,
}: KnowledgeSheetProps) {
  const pack = useMemo(
    () => getPackFor(packs, bookIndex, chapIndex, unifiedPack),
    [packs, bookIndex, chapIndex, unifiedPack]
  );
  const unit = pack?.units?.[String(verseOneBased)] ?? null;

  if (!open || !pack || !unit) {
    return null;
  }

  return (
    <>
      <div
        className="fixed inset-0 z-30 bg-[rgba(38,55,70,0.35)] backdrop-blur-[1px]"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="false"
        aria-label="선택 구절 성경배경 정보"
        className="fixed bottom-0 left-0 right-0 z-40 mx-auto flex max-h-[72vh] max-w-5xl flex-col overflow-hidden rounded-t-2xl border border-[var(--line)] bg-[var(--paper)] shadow-2xl"
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-[var(--line)]" />
        <KnowledgePanel
          bookIndex={bookIndex}
          chapIndex={chapIndex}
          verseOneBased={verseOneBased}
          packs={packs}
          unifiedPack={unifiedPack}
          sharedRegistry={sharedRegistry}
          onClose={onClose}
        />
      </aside>
    </>
  );
}
