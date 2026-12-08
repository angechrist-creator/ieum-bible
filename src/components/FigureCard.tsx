import { useEffect, useState } from 'react';
import { Maximize2, Ruler, X } from 'lucide-react';
import type { UnifiedAsset } from '../utils/packLoader';
import { sanitizeSvg } from '../utils/textRender';

const svgCache = new Map<string, string>();

interface FigureView {
  view: string;
  label?: string;
  file: string;
  scale?: string;
  note?: string;
}

interface FigureCardProps {
  asset: UnifiedAsset;
}

export function FigureCard({ asset }: FigureCardProps) {
  const views: FigureView[] = Array.isArray(asset.views) ? asset.views : [];
  const [activeIdx, setActiveIdx] = useState(0);
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  const curView = views[activeIdx] || views[0];

  useEffect(() => {
    setActiveIdx(0);
  }, [asset.id]);

  useEffect(() => {
    if (!curView?.file) {
      setSvgMarkup('');
      return;
    }
    const base = import.meta.env.BASE_URL || './';
    const url = `${base}${curView.file}`;
    const cached = svgCache.get(url);
    if (cached) {
      setSvgMarkup(cached);
      return;
    }
    let active = true;
    setLoading(true);
    fetch(url)
      .then((r) => (r.ok ? r.text() : ''))
      .then((txt) => {
        if (!active) return;
        const clean = sanitizeSvg(txt);
        if (clean) svgCache.set(url, clean);
        setSvgMarkup(clean);
      })
      .catch(() => {
        if (active) setSvgMarkup('');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [curView?.file]);

  const dims: { part?: string; length?: string; width?: string; height?: string; ref?: string }[] =
    Array.isArray(asset.dimensions) ? asset.dimensions : [];
  const mats: { part?: string; material?: string; ref?: string }[] = Array.isArray(asset.materials)
    ? asset.materials
    : [];
  const counts: { part?: string; count?: number | string; ref?: string }[] = Array.isArray(
    asset.counts
  )
    ? asset.counts
    : [];
  const recorded: string[] = Array.isArray(asset.recorded) ? asset.recorded : [];
  const inferred: string[] = Array.isArray(asset.inferred) ? asset.inferred : [];

  return (
    <div className="space-y-3">
      {/* View Switcher */}
      {views.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {views.map((v, i) => (
            <button
              key={`${v.view}-${i}`}
              type="button"
              onClick={() => setActiveIdx(i)}
              className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                i === activeIdx
                  ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                  : 'border-[var(--line)] bg-[var(--paper)] text-[var(--ink-soft)] hover:text-[var(--navy)]'
              }`}
            >
              {v.label || v.view}
            </button>
          ))}
        </div>
      )}

      {/* Technical Scale SVG Drawing */}
      <div className="relative overflow-hidden rounded-xl border border-[var(--line-soft)] bg-[#FBF8F0] p-3">
        {loading ? (
          <div className="flex h-48 items-center justify-center text-xs font-semibold text-[var(--gold)]">
            정밀 축척 도해를 불러오는 중...
          </div>
        ) : svgMarkup ? (
          <>
            <div
              className="mx-auto flex max-h-[380px] items-center justify-center [&>svg]:max-h-[360px] [&>svg]:w-auto [&>svg]:max-w-full"
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
            <button
              type="button"
              onClick={() => setZoomed(true)}
              title="도해 크게 보기"
              className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-white/95 px-2 py-1 text-[11px] font-semibold text-[var(--navy)] shadow-xs hover:bg-white"
            >
              <Maximize2 className="h-3 w-3" /> 확대
            </button>
          </>
        ) : (
          <div className="flex h-28 items-center justify-center text-xs text-[var(--ink-soft)]">
            축척 도해 파일 준비 중 — 아래 본문 치수표를 참고하세요.
          </div>
        )}
        {curView?.note && (
          <p className="mt-2 border-t border-[var(--line-soft)] pt-2 text-[11.5px] text-[var(--ink-soft)]">
            {curView.note}
          </p>
        )}
      </div>

      {/* Dimensions Table */}
      {dims.length > 0 && (
        <div className="overflow-x-auto">
          <div className="mb-1 flex items-center gap-1.5 text-[11.5px] font-bold text-[var(--navy)]">
            <Ruler className="h-3.5 w-3.5 text-[var(--gold)]" />
            <span>본문 기록 치수</span>
            {asset.cubit?.value_cm && (
              <span className="font-normal text-[var(--ink-soft)]">
                (기준: 1규빗 ≈ {asset.cubit.value_cm}cm)
              </span>
            )}
          </div>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--paper)] text-left text-[var(--navy)]">
                <th className="px-2 py-1.5 font-bold">부위</th>
                <th className="px-2 py-1.5 font-bold">길이(장)</th>
                <th className="px-2 py-1.5 font-bold">너비(광)</th>
                <th className="px-2 py-1.5 font-bold">높이(고)</th>
                <th className="px-2 py-1.5 font-bold">근거</th>
              </tr>
            </thead>
            <tbody>
              {dims.map((d, i) => (
                <tr key={i} className="border-b border-[var(--line-soft)]">
                  <td className="px-2 py-1.5 font-semibold text-[var(--navy)]">{d.part || '-'}</td>
                  <td className="px-2 py-1.5 tabular-nums">{d.length || '기록 없음'}</td>
                  <td className="px-2 py-1.5 tabular-nums">{d.width || '기록 없음'}</td>
                  <td className="px-2 py-1.5 tabular-nums">{d.height || '기록 없음'}</td>
                  <td className="px-2 py-1.5 text-[var(--blue)] whitespace-nowrap">{d.ref || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Materials & Counts */}
      {(mats.length > 0 || counts.length > 0) && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {mats.length > 0 && (
            <div className="rounded-lg border border-[var(--line-soft)] bg-[var(--paper)] p-2.5 text-xs">
              <div className="mb-1 font-bold text-[var(--navy)]">재료</div>
              <ul className="space-y-1">
                {mats.map((m, i) => (
                  <li key={i}>
                    <b className="text-[var(--navy)]">{m.part}</b>: {m.material}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {counts.length > 0 && (
            <div className="rounded-lg border border-[var(--line-soft)] bg-[var(--paper)] p-2.5 text-xs">
              <div className="mb-1 font-bold text-[var(--navy)]">기록된 수량</div>
              <div className="flex flex-wrap gap-1.5">
                {counts.map((c, i) => (
                  <span
                    key={i}
                    className="rounded-md border border-[var(--line)] bg-[var(--card)] px-2 py-0.5 font-medium text-[var(--navy)] tabular-nums"
                  >
                    {c.part} <b>{c.count}</b>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recorded vs Inferred */}
      {(recorded.length > 0 || inferred.length > 0) && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11.5px]">
          {recorded.length > 0 && (
            <div className="rounded-lg border border-[#6D8B78]/35 bg-[#F2F7F4] p-2.5">
              <div className="mb-1 font-bold text-[#3D634B]">실선 · 본문 기록 요소</div>
              <p className="text-[var(--ink)]">{recorded.join(' · ')}</p>
            </div>
          )}
          {inferred.length > 0 && (
            <div className="rounded-lg border border-[var(--stone)]/45 bg-[#F5F2EA] p-2.5">
              <div className="mb-1 font-bold text-[var(--ink-soft)]">점선 · 형태 추정 요소</div>
              <p className="text-[var(--ink-soft)]">{inferred.join(' · ')}</p>
            </div>
          )}
        </div>
      )}

      {/* Lightbox Modal */}
      {zoomed && svgMarkup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          onClick={() => setZoomed(false)}
        >
          <div
            className="relative max-h-[92vh] w-full max-w-5xl overflow-auto rounded-2xl border border-[var(--line)] bg-[#FBF8F0] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-sm font-bold text-[var(--navy)]">
                {asset.title} {curView?.label ? `— ${curView.label}` : ''}
              </h4>
              <button
                type="button"
                onClick={() => setZoomed(false)}
                className="rounded-lg bg-[var(--navy)] p-1.5 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              className="flex justify-center [&>svg]:max-h-[76vh] [&>svg]:w-auto [&>svg]:max-w-full"
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
