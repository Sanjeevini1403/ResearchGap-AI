import React, { useMemo, useState } from 'react';
import type { GraphEdge, GraphNode } from '../types';

interface Props {
  nodes: GraphNode[];
  edges: GraphEdge[];
  dark: boolean;
}

const TYPE_COLORS: Record<string, { fill: string; ring: string; label: string }> = {
  topic: { fill: '#0d9488', ring: 'rgba(13,148,136,0.22)', label: 'Research Topic' },
  gap: { fill: '#d97706', ring: 'rgba(217,119,6,0.22)', label: 'Candidate Gap' },
  paper: { fill: '#0284c7', ring: 'rgba(2,132,199,0.22)', label: 'Indexed Paper' },
  theme: { fill: '#7c3aed', ring: 'rgba(124,58,237,0.22)', label: 'Recurring Theme' },
  method: { fill: '#db2777', ring: 'rgba(219,39,119,0.22)', label: 'Methodology' },
};

export const KnowledgeGraph: React.FC<Props> = ({ nodes, edges, dark }) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hiddenTypes, setHiddenTypes] = useState<Set<string>>(new Set());

  const positioned = useMemo(() => {
    const cx = 440;
    const cy = 265;
    const visible = nodes.filter((n) => !hiddenTypes.has(n.type));
    const groups: Record<string, GraphNode[]> = { topic: [], gap: [], paper: [], theme: [], method: [] };
    visible.forEach((n) => {
      if (groups[n.type]) groups[n.type].push(n);
    });

    const coords: Record<string, { x: number; y: number; node: GraphNode }> = {};
    groups.topic.forEach((n) => {
      coords[n.id] = { x: cx, y: cy, node: n };
    });

    const placeOrbit = (items: GraphNode[], rx: number, ry: number, offsetAngle: number) => {
      items.forEach((n, idx) => {
        const angle = offsetAngle + (idx / Math.max(items.length, 1)) * Math.PI * 2;
        coords[n.id] = {
          x: cx + Math.cos(angle) * rx,
          y: cy + Math.sin(angle) * ry,
          node: n,
        };
      });
    };

    placeOrbit(groups.gap, 140, 102, -Math.PI / 2);
    placeOrbit(groups.paper, 280, 185, 0.28);
    placeOrbit(groups.theme, 375, 224, 0.72);
    placeOrbit(groups.method, 225, 152, 1.35);

    return coords;
  }, [nodes, hiddenTypes]);

  const toggleType = (t: string) => {
    setHiddenTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  };

  const selectedNode = selectedId ? positioned[selectedId]?.node : null;
  const connectedIds = useMemo(() => {
    if (!selectedId) return new Set<string>();
    const s = new Set<string>([selectedId]);
    edges.forEach((e) => {
      if (e.source === selectedId) s.add(e.target);
      if (e.target === selectedId) s.add(e.source);
    });
    return s;
  }, [selectedId, edges]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {Object.entries(TYPE_COLORS).map(([key, cfg]) => {
            const active = !hiddenTypes.has(key);
            return (
              <button
                key={key}
                onClick={() => toggleType(key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition ${
                  active
                    ? dark
                      ? 'border-white/15 bg-white/5 text-slate-200'
                      : 'border-slate-200 bg-white text-slate-700 shadow-xs'
                    : 'border-transparent opacity-40'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cfg.fill }} />
                {cfg.label}
              </button>
            );
          })}
        </div>
        <span className={`text-xs ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
          Click any node to isolate its citation &amp; concept connections
        </span>
      </div>

      <div
        className={`relative rounded-2xl border overflow-hidden ${
          dark ? 'border-white/10 bg-[#05080f]' : 'border-slate-200 bg-gradient-to-b from-slate-50 to-white'
        }`}
      >
        <svg viewBox="0 0 880 530" className="w-full h-[440px] select-none">
          <defs>
            <radialGradient id="graphGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(16,185,129,0.12)" />
              <stop offset="100%" stopColor="transparent" />
            </radialGradient>
          </defs>
          <rect width="880" height="530" fill="url(#graphGlow)" />

          {/* Subtle orbit guide rings */}
          {[105, 185, 224].map((ry, idx) => (
            <ellipse
              key={idx}
              cx={440}
              cy={265}
              rx={ry * 1.52}
              ry={ry}
              fill="none"
              stroke={dark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.05)'}
              strokeDasharray="4 6"
            />
          ))}

          {edges.map((e, i) => {
            const src = positioned[e.source];
            const dst = positioned[e.target];
            if (!src || !dst) return null;
            const highlighted =
              !selectedId ||
              (connectedIds.has(e.source) &&
                connectedIds.has(e.target) &&
                (e.source === selectedId || e.target === selectedId));
            const mx = (src.x + dst.x) / 2 + (dst.y - src.y) * 0.08;
            const my = (src.y + dst.y) / 2 - (dst.x - src.x) * 0.08;
            return (
              <path
                key={`${e.source}-${e.target}-${i}`}
                d={`M ${src.x} ${src.y} Q ${mx} ${my} ${dst.x} ${dst.y}`}
                fill="none"
                stroke={e.relation === 'evidences' ? '#d97706' : dark ? '#475569' : '#94a3b8'}
                strokeWidth={highlighted ? 1.8 : 0.8}
                strokeOpacity={selectedId ? (highlighted ? 0.9 : 0.12) : 0.42}
                strokeDasharray={e.relation === 'evidences' ? '4 3' : undefined}
              />
            );
          })}

          {Object.values(positioned).map(({ x, y, node }) => {
            const cfg = TYPE_COLORS[node.type] || TYPE_COLORS.theme;
            const radius = node.type === 'topic' ? 21 : node.type === 'gap' ? 14 : 10;
            const dimmed = selectedId && !connectedIds.has(node.id);
            return (
              <g
                key={node.id}
                transform={`translate(${x},${y})`}
                onClick={() => setSelectedId((prev) => (prev === node.id ? null : node.id))}
                className="cursor-pointer transition-opacity"
                style={{ opacity: dimmed ? 0.2 : 1 }}
              >
                <circle r={radius + 6} fill={cfg.ring} />
                <circle
                  r={radius}
                  fill={cfg.fill}
                  stroke={selectedId === node.id ? (dark ? '#ffffff' : '#0f172a') : 'rgba(255,255,255,0.65)'}
                  strokeWidth={selectedId === node.id ? 2.5 : 1.5}
                />
                <text
                  y={radius + 14}
                  textAnchor="middle"
                  className="text-[10px] font-semibold"
                  fill={dark ? '#cbd5e1' : '#334155'}
                >
                  {node.label.length > 26 ? node.label.slice(0, 26) + '…' : node.label}
                </text>
              </g>
            );
          })}
        </svg>

        {selectedNode && (
          <div
            className={`border-t px-4 py-3 flex items-center justify-between gap-4 text-xs ${
              dark ? 'border-white/10 bg-slate-900/90 text-slate-200' : 'border-slate-200 bg-white text-slate-800'
            }`}
          >
            <div>
              <span className="uppercase tracking-wider text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mr-2">
                {selectedNode.type}
              </span>
              <span className="font-semibold">{selectedNode.full_label}</span>
              {selectedNode.meta?.page && (
                <span className="ml-2 opacity-70">
                  · Page {selectedNode.meta.page} ({selectedNode.meta.section})
                </span>
              )}
              {selectedNode.meta?.confidence && (
                <span className="ml-2 opacity-70">· Confidence: {selectedNode.meta.confidence}</span>
              )}
            </div>
            <button onClick={() => setSelectedId(null)} className="text-emerald-600 font-semibold hover:underline shrink-0">
              Reset focus
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
