import React, { useEffect, useState } from 'react';
import { Command, Database, Moon, Network, Search, Smartphone, Sparkles, Sun, X } from 'lucide-react';

interface Action {
  id: string;
  label: string;
  hint: string;
  icon: React.ReactNode;
  run: () => void;
}

interface Props {
  open: boolean;
  onClose: () => void;
  dark: boolean;
  actions: Action[];
}

export const CommandPalette: React.FC<Props> = ({ open, onClose, dark, actions }) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  if (!open) return null;

  const filtered = actions.filter(
    (a) =>
      a.label.toLowerCase().includes(query.toLowerCase()) ||
      a.hint.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 bg-black/70 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg rounded-2xl border overflow-hidden shadow-2xl animate-fade-up ${
          dark ? 'border-white/15 bg-[#0b111c] text-slate-100' : 'border-slate-200 bg-white text-slate-900'
        }`}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10">
          <Search className="w-4 h-4 text-emerald-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command (e.g. demo, graph, copilot, theme, mobile)..."
            className="flex-1 bg-transparent text-sm focus:outline-none"
          />
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="max-h-72 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">No matching commands.</div>
          ) : (
            filtered.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  a.run();
                  onClose();
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition ${
                  dark ? 'hover:bg-emerald-500/15' : 'hover:bg-emerald-50'
                }`}
              >
                <span className="flex items-center gap-2.5 font-medium">
                  <span className="text-emerald-400">{a.icon}</span>
                  {a.label}
                </span>
                <span className="text-[11px] font-mono opacity-60">{a.hint}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
