import React from 'react';

interface Props {
  label: string;
  value: number;
  color: string;
  dark: boolean;
}

export const ScoreRing: React.FC<Props> = ({ label, value, color, dark }) => {
  const r = 17;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value || 0));
  const dash = (pct / 100) * circ;

  return (
    <div
      className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border ${
        dark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200/80 bg-slate-50/70'
      }`}
    >
      <svg width="42" height="42" viewBox="0 0 42 42" className="shrink-0">
        <circle
          cx="21"
          cy="21"
          r={r}
          fill="none"
          stroke={dark ? 'rgba(255,255,255,0.08)' : '#e2e8f0'}
          strokeWidth="3.5"
        />
        <circle
          cx="21"
          cy="21"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circ}`}
          transform="rotate(-90 21 21)"
        />
        <text
          x="21"
          y="24"
          textAnchor="middle"
          fill={dark ? '#f1f5f9' : '#0f172a'}
          className="text-[10px] font-bold font-mono"
        >
          {pct}
        </text>
      </svg>
      <div>
        <div className={`text-[11px] font-semibold ${dark ? 'text-slate-300' : 'text-slate-700'}`}>{label}</div>
        <div className={`text-[10px] font-mono ${dark ? 'text-slate-400' : 'text-slate-500'}`}>/ 100</div>
      </div>
    </div>
  );
};
