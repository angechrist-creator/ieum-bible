import type { UnifiedAsset } from '../utils/packLoader';

interface GenNode {
  person?: string;
  id?: string;
  name: string;
  gen?: number;
  anchor?: boolean;
  messianic?: boolean;
  note?: string;
  ref?: string;
}

interface GenEdge {
  from: string;
  to: string;
  type: string;
  ref?: string;
  note?: string;
}

const EDGE_LABEL: Record<string, string> = {
  parent: '부모→자녀',
  spouse: '배우자',
  concubine: '첩',
  half_sibling: '이복',
  levirate: '계대결혼',
  adoptive: '입양',
};

interface GenealogyChartProps {
  asset: UnifiedAsset;
}

export function GenealogyChart({ asset }: GenealogyChartProps) {
  const nodes: GenNode[] = Array.isArray(asset.nodes) ? asset.nodes : [];
  const edges: GenEdge[] = Array.isArray(asset.edges) ? asset.edges : [];
  const focusSet = new Set<string>(Array.isArray(asset.focus) ? asset.focus : []);
  const anchorSet = new Set<string>(Array.isArray(asset.anchors) ? asset.anchors : []);

  if (!nodes.length) {
    return <p className="text-xs text-[var(--ink-soft)]">계보 노드가 없습니다.</p>;
  }

  const byGen = new Map<number, GenNode[]>();
  const nameById = new Map<string, string>();
  for (const n of nodes) {
    const id = n.person || n.id || n.name;
    nameById.set(id, n.name);
    const g = Number.isFinite(n.gen) ? Number(n.gen) : 0;
    const list = byGen.get(g) || [];
    list.push(n);
    byGen.set(g, list);
  }
  const genLevels = Array.from(byGen.keys()).sort((a, b) => a - b);

  return (
    <div className="space-y-3">
      {/* Generation Tree Cards */}
      <div className="space-y-2.5 rounded-xl border border-[var(--line-soft)] bg-[#FAF7EF] p-3">
        {genLevels.map((gen, gIdx) => {
          const list = byGen.get(gen) || [];
          return (
            <div key={gen} className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="rounded bg-[var(--night-2)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--ink-soft)] tabular-nums">
                  {gIdx + 1}세대
                </span>
                <div className="h-px flex-1 bg-[var(--line-soft)]" />
              </div>
              <div className="flex flex-wrap gap-2">
                {list.map((n, ni) => {
                  const id = n.person || n.id || n.name;
                  const isAnchor = Boolean(n.anchor || anchorSet.has(id));
                  const isFocus = focusSet.has(id);
                  return (
                    <div
                      key={`${id}-${ni}`}
                      className={`rounded-lg px-2.5 py-1.5 text-xs ${
                        isAnchor
                          ? 'border-2 border-[var(--gold)] bg-[var(--gold-soft)]/70'
                          : isFocus
                            ? 'border border-[var(--navy)] bg-white shadow-2xs'
                            : 'border border-[var(--line)] bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        {isAnchor && <span className="text-[var(--gold)]">★</span>}
                        <span className={isFocus || isAnchor ? 'font-bold text-[var(--navy)]' : 'font-medium text-[var(--ink)]'}>
                          {n.name}
                        </span>
                        {n.messianic && (
                          <span className="rounded bg-[#F4EBE0] px-1 text-[9.5px] font-bold text-[#B18C55]">
                            메시아 계보
                          </span>
                        )}
                      </div>
                      {n.note && <div className="mt-0.5 text-[10.5px] text-[var(--ink-soft)]">{n.note}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Relations summary */}
      {edges.length > 0 && (
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {edges.slice(0, 20).map((e, i) => {
            const fromNm = nameById.get(e.from) || e.from.replace(/^PERSON\./, '');
            const toNm = nameById.get(e.to) || e.to.replace(/^PERSON\./, '');
            const isSpouse = e.type === 'spouse' || e.type === 'concubine';
            return (
              <span
                key={i}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--line-soft)] bg-[var(--paper)] px-2 py-0.5 text-[var(--ink)]"
              >
                <b className="text-[var(--navy)]">{fromNm}</b>
                <span className="text-[var(--gold)]">{isSpouse ? '═' : '→'}</span>
                <b className="text-[var(--navy)]">{toNm}</b>
                <span className="text-[10px] text-[var(--ink-soft)]">
                  ({EDGE_LABEL[e.type] || e.type}{e.ref ? ` · ${e.ref}` : ''})
                </span>
              </span>
            );
          })}
        </div>
      )}

      {(asset.birth_order_note || asset.note) && (
        <p className="rounded-lg bg-[var(--paper)] px-3 py-2 text-[11.5px] text-[var(--ink-soft)]">
          {asset.birth_order_note || asset.note}
        </p>
      )}
    </div>
  );
}
