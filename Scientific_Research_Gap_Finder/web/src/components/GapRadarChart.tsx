import React, { useState } from 'react';
import type { CandidateGap } from '../types';

interface Props {
  gaps: CandidateGap[];
  dark: boolean;
}

const COLORS = ['#0d9488', '#0284c7', '#7c3aed'];

export const GapRadarChart: React.FC<Props> = ({ gaps, dark }) => {
  const topGaps = gaps.slice(0, 3);
  const [hidden, setHidden] = useState<Set<number>>(new Set());

  if (!topGaps.length) return null;

  const size = 320;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 104;
  const axes = [
    { key: 'novelty_score', label: 'Novelty', angle: -Math.PI / 2 },
    { key: 'feasibility_score', label: 'Feasibility', angle: 0 },
    { key: 'impact_score', label: 'Impact', angle: Math.PI / 2 },
    { key: 'evidence_strength', label: 'Evidence', angle: Math.PI },
  ] as const;

  const pt = (val: number, angle: number) => {
    const r = (Math.max(15, Math.min(100, val)) / 100) * maxR;
    return `${cx + Math.cos(angle) * r},${cy + Math.sin(angle) * r}`;
  };

  return (
    <div
      className={`rounded-2xl border p-5 ${
        dark ? 'border-white/10 bg-slate-900/50' : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <h4 className="text-sm font-bold">4-Axis Gap Radar Profile</h4>
          <p className={`text-xs ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
            Comparing top candidate gaps across Novelty, Feasibility, Impact &amp; Evidence
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {topGaps.map((_, idx) => {
            const off = hidden.has(idx);
            return (
              <button
                key={idx}
                onClick={() =>
                  setHidden((prev) => {
                    const next = new Set(prev);
                    if (next.has(idx)) next.delete(idx);
                    else next.add(idx);
                    return next;
                  })
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono border transition ${
                  off
                    ? 'opacity-35 border-transparent'
                    : dark
                    ? 'border-white/15 bg-white/5 text-slate-200'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS[idx] }} />
                G{idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-[260px]">
        {[25, 50, 75, 100].map((ring) => {
          const pts = axes.map((a) => pt(ring, a.angle)).join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill="none"
              stroke={dark ? 'rgba(255,255,255,0.08)' : '#e2e8f0'}
              strokeWidth={1}
            />
          );
        })}

        {axes.map((a) => {
          const endX = cx + Math.cos(a.angle) * maxR;
          const endY = cy + Math.sin(a.angle) * maxR;
          const lblX = cx + Math.cos(a.angle) * (maxR + 24);
          const lblY = cy + Math.sin(a.angle) * (maxR + 20);
          return (
            <g key={a.key}>
              <line x1={cx} y1={cy} x2={endX} y2={endY} stroke={dark ? 'rgba(255,255,255,0.1)' : '#cbd5e1'} />
              <text
                x={lblX}
                y={lblY + 3}
                textAnchor="middle"
                fill={dark ? '#94a3b8' : '#334155'}
                className="text-[11px] font-semibold"
              >
                {a.label}
              </text>
            </g>
          );
        })}

        {topGaps.map((g, idx) => {
          if (hidden.has(idx)) return null;
          const color = COLORS[idx];
          const points = axes.map((a) => pt(Number((g as any)[a.key] || 70), a.angle)).join(' ');
          return (
            <g key={idx}>
              <polygon points={points} fill={color} fillOpacity={0.18} stroke={color} strokeWidth={2.2} />
            </g>
          );
        })}
      </svg>
    </div>
  );
};
