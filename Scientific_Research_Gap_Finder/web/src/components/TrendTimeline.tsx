import React from 'react';

interface TrendData {
  total_papers: number;
  total_citations: number;
  timeline: { year: number; papers: number; citations: number }[];
  top_venues: { venue: string; count: number }[];
  references: { title: string; year?: number | null; doi: string; arxiv_id: string; citations: number }[];
}

interface Props {
  data: TrendData | null;
  dark: boolean;
}

export const TrendTimeline: React.FC<Props> = ({ data, dark }) => {
  if (!data || !data.timeline.length) return null;

  const maxPapers = Math.max(...data.timeline.map((t) => t.papers), 1);

  return (
    <div
      className={`rounded-2xl border p-5 space-y-4 ${
        dark ? 'border-white/10 bg-[#0d1421]/90' : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold">Research Trend &amp; Extracted Identifiers</h4>
          <p className={`text-xs ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
            Publication timeline, citation density, and auto-extracted DOI / arXiv references
          </p>
        </div>
        <div className="flex gap-3 text-xs font-mono">
          <span className="text-emerald-600 font-bold">{data.total_papers} papers</span>
          <span className="text-sky-600 font-bold">{data.total_citations} total citations</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Year Bars */}
        <div className="space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider opacity-70">Papers by Publication Year</div>
          {data.timeline.map((item) => (
            <div key={item.year} className="space-y-1">
              <div className="flex justify-between text-xs font-mono">
                <span className="font-semibold">{item.year}</span>
                <span>
                  {item.papers} paper(s) · {item.citations} cites
                </span>
              </div>
              <div className={`h-2 rounded-full overflow-hidden ${dark ? 'bg-white/10' : 'bg-slate-100'}`}>
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-400"
                  style={{ width: `${Math.max(12, (item.papers / maxPapers) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Auto-extracted DOI/arXiv Identifiers */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider opacity-70">
            Extracted DOI / arXiv References
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {data.references.length === 0 ? (
              <p className="text-xs opacity-60">No DOI or arXiv IDs detected in current workspace.</p>
            ) : (
              data.references.map((ref, idx) => (
                <div
                  key={idx}
                  className={`p-2 rounded-lg border text-[11px] flex items-center justify-between gap-2 ${
                    dark ? 'border-white/10 bg-white/[0.02]' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <span className="font-medium truncate">{ref.title}</span>
                  <span className="font-mono shrink-0 text-emerald-600">
                    {ref.arxiv_id ? `arXiv:${ref.arxiv_id}` : ref.doi}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
