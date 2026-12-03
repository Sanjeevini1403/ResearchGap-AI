import React, { useState } from 'react';
import type { CandidateGap } from '../types';

interface Props {
  gaps: CandidateGap[];
  dark: boolean;
}

export const GapMatrixChart: React.FC<Props> = ({ gaps, dark }) => {
  const [hovered, setHovered] = useState<number | null>(null);

  if (!gaps.length) return null;

  const w = 520;
  const h = 320;
  const pad = 48;

  const confColor = (c: string) =>
    c === 'High' ? '#0d9488' : c === 'Medium' ? '#d97706' : '#e11d48';

  return (
    <div
      className={`rounded-2xl border p-5 ${
        dark ? 'border-white/10 bg-slate-900/50' : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div className="flex items-center justify-between mb-3">
        <div>
          <h4 className="text-sm font-bold">2D Gap Priority Matrix</h4>
          <p className={`text-xs ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
            Feasibility (X) vs. Novelty (Y) · Bubble size = Research Impact
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-teal-600 inline-block" /> High</span>
          <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-amber-600 inline-block" /> Medium</span>
          <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-rose-600 inline-block" /> Low</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[260px]">
        <rect
          x={pad + (w - 2 * pad) * 0.5}
          y={pad}
          width={(w - 2 * pad) * 0.5}
          height={(h - 2 * pad) * 0.5}
          fill={dark ? 'rgba(16,185,129,0.08)' : 'rgba(13,148,136,0.07)'}
          rx={6}
        />
        <text
          x={w - pad - 8}
          y={pad + (h - 2 * pad) * 0.5 - 8}
          textAnchor="end"
          fill="#0d9488"
          className="text-[10px] font-bold"
        >
          HIGH-VALUE SWEET SPOT
        </text>

        {[25, 50, 75, 100].map((v) => {
          const x = pad + (v / 100) * (w - 2 * pad);
          const y = h - pad - (v / 100) * (h - 2 * pad);
          return (
            <g key={v}>
              <line x1={x} y1={pad} x2={x} y2={h - pad} stroke={dark ? 'rgba(255,255,255,0.06)' : '#e2e8f0'} />
              <line x1={pad} y1={y} x2={w - pad} y2={y} stroke={dark ? 'rgba(255,255,255,0.06)' : '#e2e8f0'} />
              <text x={x} y={h - pad + 16} textAnchor="middle" fill="#64748b" className="text-[10px]">
                {v}
              </text>
              <text x={pad - 8} y={y + 3} textAnchor="end" fill="#64748b" className="text-[10px]">
                {v}
              </text>
            </g>
          );
        })}

        <text x={w / 2} y={h - 8} textAnchor="middle" fill={dark ? '#94a3b8' : '#475569'} className="text-[11px] font-medium">
          Feasibility Score →
        </text>
        <text
          x={14}
          y={h / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${h / 2})`}
          fill={dark ? '#94a3b8' : '#475569'}
          className="text-[11px] font-medium"
        >
          Novelty Score →
        </text>

        {gaps.map((g, idx) => {
          const x = pad + (Math.min(100, Math.max(0, g.feasibility_score || 60)) / 100) * (w - 2 * pad);
          const y = h - pad - (Math.min(100, Math.max(0, g.novelty_score || 60)) / 100) * (h - 2 * pad);
          const r = 11 + ((g.impact_score || 70) / 100) * 10;
          const color = confColor(g.confidence);
          return (
            <g
              key={idx}
              className="cursor-pointer"
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
            >
              <circle cx={x} cy={y} r={r + 5} fill={color} fillOpacity={0.16} />
              <circle cx={x} cy={y} r={r} fill={color} stroke="#ffffff" strokeWidth={hovered === idx ? 2.5 : 1.5} />
              <text x={x} y={y + 4} textAnchor="middle" fill="#ffffff" className="text-[10px] font-bold">
                G{idx + 1}
              </text>
            </g>
          );
        })}
      </svg>

      {hovered !== null && gaps[hovered] && (
        <div
          className={`mt-2 p-2.5 rounded-xl text-xs border ${
            dark ? 'border-white/10 bg-white/5 text-slate-200' : 'border-slate-200 bg-slate-50 text-slate-800'
          }`}
        >
          <span className="font-bold text-teal-600">G{hovered + 1}:</span> {gaps[hovered].title} —{' '}
          <span className="opacity-80">
            Novelty {gaps[hovered].novelty_score} · Feasibility {gaps[hovered].feasibility_score} · Impact{' '}
            {gaps[hovered].impact_score}
          </span>
        </div>
      )}
    </div>
  );
};
