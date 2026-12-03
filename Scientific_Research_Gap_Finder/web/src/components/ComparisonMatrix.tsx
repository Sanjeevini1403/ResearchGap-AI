import React from 'react';
import type { ComparisonRow } from '../types';

interface Props {
  rows: ComparisonRow[];
  dark: boolean;
  onSelectPaper?: (paperId: string) => void;
}

export const ComparisonMatrix: React.FC<Props> = ({ rows, dark, onSelectPaper }) => {
  if (!rows.length) {
    return (
      <div
        className={`rounded-2xl border p-6 text-center text-xs ${
          dark ? 'border-white/10 text-slate-400' : 'border-slate-200 bg-white text-slate-500'
        }`}
      >
        Index at least one paper to inspect the cross-paper Methodology &amp; Limitation Comparison Matrix.
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border overflow-hidden ${
        dark ? 'border-white/10 bg-[#0b111c]/90' : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div
        className={`px-5 py-4 border-b flex flex-wrap items-center justify-between gap-2 ${
          dark ? 'border-white/10' : 'border-slate-200'
        }`}
      >
        <div>
          <h3 className="text-base font-bold">Cross-Paper Literature Comparison Matrix</h3>
          <p className={`text-xs ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
            Side-by-side synthesis of methodologies, datasets, and bottlenecks across {rows.length} paper(s)
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className={dark ? 'bg-white/[0.03] text-slate-300' : 'bg-slate-50 text-slate-700'}>
              <th className={`p-3.5 font-semibold border-b min-w-[220px] ${dark ? 'border-white/10' : 'border-slate-200'}`}>
                Paper
              </th>
              <th className={`p-3.5 font-semibold border-b min-w-[210px] ${dark ? 'border-white/10' : 'border-slate-200'}`}>
                Methodology Highlight
              </th>
              <th className={`p-3.5 font-semibold border-b min-w-[210px] ${dark ? 'border-white/10' : 'border-slate-200'}`}>
                Key Limitation / Bottleneck
              </th>
              <th className={`p-3.5 font-semibold border-b min-w-[140px] ${dark ? 'border-white/10' : 'border-slate-200'}`}>
                Datasets / Cohorts
              </th>
              <th className={`p-3.5 font-semibold border-b text-right ${dark ? 'border-white/10' : 'border-slate-200'}`}>
                Cites / Chunks
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.paper_id}
                onClick={() => onSelectPaper?.(r.paper_id)}
                className={`cursor-pointer transition ${
                  dark ? 'hover:bg-white/[0.04] border-b border-white/5' : 'hover:bg-emerald-50/40 border-b border-slate-100'
                }`}
              >
                <td className="p-3.5 align-top">
                  <div className={`font-bold leading-snug hover:underline line-clamp-2 ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                    {r.title}
                  </div>
                  <div className={`text-[11px] mt-1 ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {r.authors} {r.year ? `(${r.year})` : ''}
                  </div>
                </td>
                <td className={`p-3.5 align-top leading-relaxed ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
                  {r.method_highlight}
                </td>
                <td className={`p-3.5 align-top leading-relaxed ${dark ? 'text-amber-300/90' : 'text-amber-800'}`}>
                  {r.limitation_highlight}
                </td>
                <td className="p-3.5 align-top">
                  <div className="flex flex-wrap gap-1">
                    {r.datasets.length ? (
                      r.datasets.map((d) => (
                        <span
                          key={d}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono border ${
                            dark
                              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/20'
                              : 'bg-sky-50 text-sky-800 border-sky-200'
                          }`}
                        >
                          {d}
                        </span>
                      ))
                    ) : (
                      <span className="opacity-50">—</span>
                    )}
                  </div>
                </td>
                <td className="p-3.5 align-top text-right font-mono">
                  <div className="font-bold">{r.citation_count}</div>
                  <div className="text-[10px] opacity-65">{r.chunks} chunks</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
