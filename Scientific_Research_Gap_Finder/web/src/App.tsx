import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Bot,
  CheckCircle2,
  Command,
  Compass,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Globe,
  Layers,
  Loader2,
  Moon,
  Network,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { api } from './api';
import { CommandPalette } from './components/CommandPalette';
import { ComparisonMatrix } from './components/ComparisonMatrix';
import { GapMatrixChart } from './components/GapMatrixChart';
import { GapRadarChart } from './components/GapRadarChart';
import { KnowledgeGraph } from './components/KnowledgeGraph';
import { MobileConnectModal } from './components/MobileConnectModal';
import { ScoreRing } from './components/ScoreRing';
import { TrendTimeline } from './components/TrendTimeline';
import type {
  ActivityEvent,
  CandidateGap,
  ChatMessage,
  ComparisonRow,
  GapBookmark,
  HealthInfo,
  NoveltyCheckResult,
  Paper,
  ReportSummary,
  ResearchReport,
  ScholarlyResult,
  Workspace,
} from './types';

type TabId = 'discover' | 'corpus' | 'graph' | 'copilot' | 'bookmarks' | 'eval';

const PIPELINE_STEPS = [
  { id: 'retrieval', label: '1. Hybrid Retrieval' },
  { id: 'stage_1', label: '2. Topic Mapper' },
  { id: 'stage_2', label: '3. Methodology Analyst' },
  { id: 'stage_3', label: '4. Limitation Analyst' },
  { id: 'stage_4', label: '5. Gap Proposer' },
  { id: 'stage_5', label: '6. Evidence Verifier' },
];

export default function App() {
  // Default to Warm Academic Editorial Light theme (toggleable to Obsidian Dark)
  const [dark, setDark] = useState(false);
  const [tab, setTab] = useState<TabId>('discover');
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState('default');
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [comparisonRows, setComparisonRows] = useState<ComparisonRow[]>([]);
  const [trendData, setTrendData] = useState<any>(null);
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [activeReport, setActiveReport] = useState<ResearchReport | null>(null);
  const [bookmarks, setBookmarks] = useState<GapBookmark[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [activities, setActivities] = useState<ActivityEvent[]>([]);

  // Realtime WS & Modals
  const [wsConnected, setWsConnected] = useState(false);
  const [toast, setToast] = useState<{ title: string; type: 'ok' | 'err' } | null>(null);
  const [mobileModalOpen, setMobileModalOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [inspectedPaper, setInspectedPaper] = useState<Paper | null>(null);

  // New Workspace Modal
  const [wsModalOpen, setWsModalOpen] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [newWsDomain, setNewWsDomain] = useState('AI & Healthcare');

  // Discovery / Analysis state
  const [topic, setTopic] = useState('');
  const [topK, setTopK] = useState(14);
  const [focusMode, setFocusMode] = useState<'balanced' | 'methodology' | 'limitations' | 'datasets'>('balanced');
  const [selectedPaperIds, setSelectedPaperIds] = useState<string[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [pipelineProgress, setPipelineProgress] = useState(0);
  const [activeStageId, setActiveStageId] = useState<string | null>(null);
  const [pipelineStage, setPipelineStage] = useState<{ title: string; detail: string } | null>(null);
  const [highlightedEvId, setHighlightedEvId] = useState<number | null>(null);
  const [noveltyResults, setNoveltyResults] = useState<Record<number, NoveltyCheckResult>>({});
  const [noveltyLoading, setNoveltyLoading] = useState<Record<number, boolean>>({});

  // Corpus & Scholarly Search
  const [uploading, setUploading] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [scholarlyQuery, setScholarlyQuery] = useState('');
  const [scholarlySource, setScholarlySource] = useState<'all' | 'arxiv' | 'openalex'>('all');
  const [scholarlyResults, setScholarlyResults] = useState<ScholarlyResult[]>([]);
  const [searchingScholarly, setSearchingScholarly] = useState(false);
  const [ingestingId, setIngestingId] = useState<string | null>(null);

  // Copilot Chat
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Eval Lab
  const [evalQuery, setEvalQuery] = useState('');
  const [evalData, setEvalData] = useState<any>(null);
  const [evalLoading, setEvalLoading] = useState(false);

  const showToast = useCallback((title: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ title, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const refreshWorkspaceData = useCallback(
    async (wsId = workspaceId) => {
      try {
        const [wsList, h, pList, compList, trends, rList, bList, cList, actList] = await Promise.all([
          api.workspaces.list(),
          api.health(wsId),
          api.papers.list(wsId),
          api.papers.comparison(wsId),
          api.papers.trends(wsId),
          api.research.reports(wsId),
          api.bookmarks.list(wsId),
          api.chat.list(wsId),
          api.metrics.activity(wsId),
        ]);
        setWorkspaces(wsList);
        setHealth(h);
        setPapers(pList);
        setComparisonRows(compList);
        setTrendData(trends);
        setReports(rList);
        setBookmarks(bList);
        setChatMessages(cList);
        setActivities(actList);
        if (rList.length > 0 && !activeReport) {
          const full = await api.research.getReport(rList[0].report_id);
          setActiveReport(full);
        }
      } catch (e) {
        console.error(e);
      }
    },
    [workspaceId, activeReport],
  );

  useEffect(() => {
    refreshWorkspaceData(workspaceId);
  }, [workspaceId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // WebSocket real-time connection
  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/workspace/${encodeURIComponent(workspaceId)}`;
    let ws: WebSocket | null = null;
    let closedByCleanup = false;

    const connect = () => {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByCleanup) setTimeout(connect, 2500);
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.event === 'paper.indexed' || msg.event === 'paper.deleted' || msg.event === 'gap.bookmarked' || msg.event === 'gap.updated') {
            refreshWorkspaceData(workspaceId);
          } else if (msg.event === 'analysis.stage') {
            setActiveStageId(msg.payload.stage || null);
            setPipelineStage({ title: msg.payload.title, detail: msg.payload.detail });
            if (msg.payload.progress) setPipelineProgress(msg.payload.progress);
          } else if (msg.event === 'analysis.complete') {
            setActiveStageId('complete');
            setPipelineProgress(100);
            refreshWorkspaceData(workspaceId);
          } else if (msg.event === 'chat.message') {
            api.chat.list(workspaceId).then(setChatMessages).catch(() => {});
          }
        } catch {
          // ignore
        }
      };
    };

    connect();
    const ping = setInterval(() => {
      if (ws && ws.readyState === WebSocket.OPEN) ws.send('ping');
    }, 20000);

    return () => {
      closedByCleanup = true;
      clearInterval(ping);
      ws?.close();
    };
  }, [workspaceId, refreshWorkspaceData]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === workspaceId) || workspaces[0],
    [workspaces, workspaceId],
  );

  const handleSeedDemo = async () => {
    setSeedingDemo(true);
    try {
      const res = await api.papers.demoSeed(workspaceId);
      showToast(
        res.seeded_count > 0
          ? `Indexed ${res.seeded_count} curated demo papers into this workspace!`
          : 'Demo papers already indexed in this workspace.',
      );
      if (!topic.trim()) {
        setTopic('Explainable federated vision transformers and clinical RAG under domain shift and resource constraints');
      }
      await refreshWorkspaceData(workspaceId);
    } catch (e: any) {
      showToast(e.message, 'err');
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleFilesUpload = async (files: FileList | File[]) => {
    const pdfs = Array.from(files).filter((f) => f.name.toLowerCase().endsWith('.pdf'));
    if (!pdfs.length) {
      showToast('Please select PDF files only.', 'err');
      return;
    }
    setUploading(true);
    try {
      for (const file of pdfs) {
        const res = await api.papers.upload(file, workspaceId);
        showToast(`Indexed "${res.title}" (${res.chunks} chunks)`);
      }
      await refreshWorkspaceData(workspaceId);
    } catch (e: any) {
      showToast(e.message, 'err');
    } finally {
      setUploading(false);
    }
  };

  const handleScholarlySearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (scholarlyQuery.trim().length < 2) return;
    setSearchingScholarly(true);
    try {
      const res = await api.scholarly.search(scholarlyQuery.trim(), scholarlySource, 10);
      setScholarlyResults(res.results);
      if (!res.results.length) showToast('No matching external papers found.', 'err');
    } catch (err: any) {
      showToast(err.message, 'err');
    } finally {
      setSearchingScholarly(false);
    }
  };

  const handleIngestScholarly = async (item: ScholarlyResult) => {
    setIngestingId(item.id);
    try {
      const res = await api.scholarly.ingest(item, workspaceId);
      showToast(`Imported "${res.title}" (${res.full_pdf ? 'Full PDF' : 'Abstract'})`);
      await refreshWorkspaceData(workspaceId);
    } catch (err: any) {
      showToast(err.message, 'err');
    } finally {
      setIngestingId(null);
    }
  };

  const handleAnalyze = async () => {
    if (topic.trim().length < 5) {
      showToast('Enter a research topic (min 5 characters).', 'err');
      return;
    }
    setAnalyzing(true);
    setPipelineProgress(8);
    setActiveStageId('retrieval');
    setPipelineStage({ title: 'Running Hybrid Semantic + BM25 Retrieval', detail: 'Searching indexed chunks...' });
    setNoveltyResults({});
    try {
      await api.research.analyzeStream(
        {
          topic: topic.trim(),
          top_k: topK,
          workspace_id: workspaceId,
          paper_ids: selectedPaperIds.length ? selectedPaperIds : undefined,
          focus_mode: focusMode,
        },
        (ev) => {
          if (ev.type === 'stage') {
            setActiveStageId(ev.stage || null);
            setPipelineProgress(ev.progress || 40);
            setPipelineStage({ title: ev.title || 'Processing', detail: ev.detail || '' });
          } else if (ev.type === 'error') {
            showToast(ev.detail || 'Analysis error', 'err');
          } else if (ev.type === 'complete' && ev.report) {
            setActiveStageId('complete');
            setPipelineProgress(100);
            setPipelineStage({
              title: 'All 6 Analysis Stages Complete',
              detail: `Generated ${ev.report.candidate_gaps.length} candidate gaps in ${ev.report.duration_ms} ms`,
            });
            setActiveReport(ev.report);
            showToast(`Generated ${ev.report.candidate_gaps.length} candidate gaps in ${ev.report.duration_ms} ms`);
            refreshWorkspaceData(workspaceId);
          }
        },
      );
    } catch (e: any) {
      showToast(e.message, 'err');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleNoveltyCheck = async (idx: number, gap: CandidateGap) => {
    setNoveltyLoading((p) => ({ ...p, [idx]: true }));
    try {
      const res = await api.scholarly.noveltyCheck(
        gap.title,
        gap.possible_research_question,
        activeReport?.themes.slice(0, 4) || [],
      );
      setNoveltyResults((p) => ({ ...p, [idx]: res }));
    } catch (e: any) {
      showToast(e.message, 'err');
    } finally {
      setNoveltyLoading((p) => ({ ...p, [idx]: false }));
    }
  };

  const handleBookmarkGap = async (idx: number, gap: CandidateGap) => {
    if (!activeReport) return;
    try {
      await api.bookmarks.create({
        workspace_id: workspaceId,
        report_id: activeReport.report_id,
        gap_index: idx,
        title: gap.title,
        description: gap.description,
        research_question: gap.possible_research_question,
        confidence: gap.confidence,
        novelty_score: gap.novelty_score || 75,
        feasibility_score: gap.feasibility_score || 72,
        impact_score: gap.impact_score || 80,
        status: 'candidate',
        notes: '',
      });
      showToast('Gap saved to Gap Tracker!');
      await refreshWorkspaceData(workspaceId);
    } catch (e: any) {
      showToast(e.message, 'err');
    }
  };

  const handleSendChat = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (chatInput.trim().length < 2 || chatSending) return;
    const q = chatInput.trim();
    setChatInput('');
    setChatSending(true);
    try {
      const res = await api.chat.send(workspaceId, q, 8);
      setChatMessages((prev) => [...prev, res.user_message, res.assistant_message]);
    } catch (err: any) {
      showToast(err.message, 'err');
    } finally {
      setChatSending(false);
    }
  };

  const handleRunEval = async () => {
    const q = evalQuery.trim() || topic.trim() || 'deep learning limitations and generalization';
    setEvalLoading(true);
    try {
      const res = await api.metrics.retrieval(q, workspaceId, 10);
      setEvalData(res);
    } catch (err: any) {
      showToast(err.message, 'err');
    } finally {
      setEvalLoading(false);
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newWsName.trim().length < 2) return;
    try {
      const created = await api.workspaces.create({
        name: newWsName.trim(),
        domain: newWsDomain.trim() || 'Science',
        description: '',
        color: '#0d9488',
      });
      setNewWsName('');
      setWsModalOpen(false);
      setActiveReport(null);
      setWorkspaceId(created.id);
      showToast(`Created workspace "${created.name}"`);
    } catch (err: any) {
      showToast(err.message, 'err');
    }
  };

  // Theme-consistent semantic styling
  const cardCls = dark
    ? 'rounded-2xl border border-white/10 bg-[#0d1421]/90 backdrop-blur-xl shadow-xl shadow-black/25'
    : 'rounded-2xl border border-slate-200/90 bg-white/95 backdrop-blur-xl shadow-[0_8px_30px_rgb(15,23,42,0.04)]';
  const subCardCls = dark
    ? 'rounded-xl border border-white/10 bg-white/[0.03]'
    : 'rounded-xl border border-slate-200/80 bg-slate-50/75';
  const mutedCls = dark ? 'text-slate-400' : 'text-slate-500';
  const bodyTextCls = dark ? 'text-slate-300' : 'text-slate-700';
  const accentTextCls = dark ? 'text-emerald-400' : 'text-emerald-700';
  const inputCls = dark
    ? 'w-full rounded-xl border border-white/12 bg-[#070b12] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none'
    : 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-600 focus:outline-none shadow-xs';
  const selectCls = dark
    ? 'rounded-xl border border-white/12 bg-[#070b12] px-3 py-1.5 text-xs text-slate-100 focus:outline-none'
    : 'rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:outline-none shadow-xs';

  const navItems: { id: TabId; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'discover', label: 'Research Studio', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'corpus', label: 'Literature & ArXiv', icon: <Database className="w-4 h-4" />, badge: papers.length },
    { id: 'graph', label: 'Visual Analytics', icon: <Network className="w-4 h-4" /> },
    { id: 'copilot', label: 'Copilot Chat', icon: <Bot className="w-4 h-4" /> },
    { id: 'bookmarks', label: 'Gap Tracker', icon: <BookmarkCheck className="w-4 h-4" />, badge: bookmarks.length },
    { id: 'eval', label: 'Eval Lab', icon: <BarChart3 className="w-4 h-4" /> },
  ];

  const paletteActions = [
    { id: 'demo', label: 'Load 4 Curated Demo Papers', hint: '1-Click Seed', icon: <Wand2 className="w-4 h-4" />, run: handleSeedDemo },
    { id: 'tab-discover', label: 'Open Research Studio', hint: 'Tab', icon: <Sparkles className="w-4 h-4" />, run: () => setTab('discover') },
    { id: 'tab-corpus', label: 'Open Literature & ArXiv Search', hint: 'Tab', icon: <Database className="w-4 h-4" />, run: () => setTab('corpus') },
    { id: 'tab-graph', label: 'Open Visual Analytics & Graph', hint: 'Tab', icon: <Network className="w-4 h-4" />, run: () => setTab('graph') },
    { id: 'tab-copilot', label: 'Open Grounded Copilot Chat', hint: 'Tab', icon: <Bot className="w-4 h-4" />, run: () => setTab('copilot') },
    { id: 'mobile', label: 'Pair Mobile Companion App (QR)', hint: 'Mobile', icon: <Smartphone className="w-4 h-4" />, run: () => setMobileModalOpen(true) },
    { id: 'theme', label: dark ? 'Switch to Academic Light Theme' : 'Switch to Obsidian Dark Theme', hint: 'Theme', icon: dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />, run: () => setDark((d) => !d) },
  ];

  const activeStageIndex = PIPELINE_STEPS.findIndex((s) => s.id === activeStageId);

  return (
    <div className={`min-h-screen transition-colors ${dark ? 'editorial-bg-dark text-slate-100' : 'editorial-bg-light text-slate-900'}`}>
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl border text-xs font-medium shadow-2xl animate-fade-up ${
            toast.type === 'err'
              ? 'bg-rose-600 border-rose-500 text-white'
              : 'bg-emerald-700 border-emerald-600 text-white'
          }`}
        >
          {toast.type === 'err' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toast.title}</span>
        </div>
      )}

      <MobileConnectModal open={mobileModalOpen} onClose={() => setMobileModalOpen(false)} dark={dark} />
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} dark={dark} actions={paletteActions} />

      {/* Paper Inspector Slide-Over Drawer */}
      {inspectedPaper && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs" onClick={() => setInspectedPaper(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg h-full overflow-y-auto border-l p-6 space-y-5 shadow-2xl ${
              dark ? 'border-white/15 bg-[#090e18] text-slate-100' : 'border-slate-200 bg-white text-slate-900'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold ${
                  dark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {inspectedPaper.source_type.toUpperCase()}
              </span>
              <button
                onClick={() => setInspectedPaper(null)}
                className={`p-1.5 rounded-lg ${dark ? 'hover:bg-white/10' : 'hover:bg-slate-100'}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <h3 className="text-lg font-extrabold leading-snug">{inspectedPaper.title}</h3>
              <p className={`text-xs mt-1 ${mutedCls}`}>
                {inspectedPaper.authors} {inspectedPaper.year ? `(${inspectedPaper.year})` : ''}
              </p>
              {inspectedPaper.venue && (
                <p className={`text-xs font-medium mt-0.5 ${dark ? 'text-cyan-400' : 'text-sky-700'}`}>{inspectedPaper.venue}</p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center font-mono">
              <div className={`${subCardCls} p-3`}>
                <div className="text-lg font-bold">{inspectedPaper.pages}</div>
                <div className={`text-[10px] ${mutedCls}`}>Pages</div>
              </div>
              <div className={`${subCardCls} p-3`}>
                <div className={`text-lg font-bold ${accentTextCls}`}>{inspectedPaper.chunks}</div>
                <div className={`text-[10px] ${mutedCls}`}>Chunks</div>
              </div>
              <div className={`${subCardCls} p-3`}>
                <div className={`text-lg font-bold ${dark ? 'text-cyan-400' : 'text-sky-700'}`}>{inspectedPaper.citation_count}</div>
                <div className={`text-[10px] ${mutedCls}`}>Citations</div>
              </div>
            </div>

            {inspectedPaper.abstract && (
              <div className="space-y-1.5">
                <div className={`text-xs font-bold uppercase tracking-wider ${accentTextCls}`}>Abstract</div>
                <p className={`text-xs leading-relaxed ${bodyTextCls}`}>{inspectedPaper.abstract}</p>
              </div>
            )}

            {inspectedPaper.sections && Object.keys(inspectedPaper.sections).length > 0 && (
              <div className="space-y-2">
                <div className={`text-xs font-bold uppercase tracking-wider ${dark ? 'text-cyan-400' : 'text-sky-700'}`}>
                  Section Coverage
                </div>
                <div className="space-y-1.5">
                  {Object.entries(inspectedPaper.sections).map(([sec, cnt]) => (
                    <div key={sec} className="flex items-center justify-between text-xs">
                      <span>{sec}</span>
                      <span className={`font-mono font-semibold ${accentTextCls}`}>{cnt} chunks</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              {inspectedPaper.doi && (
                <a
                  href={`https://doi.org/${inspectedPaper.doi}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border ${
                    dark ? 'border-white/10 hover:border-cyan-400/50' : 'border-slate-200 hover:border-sky-400'
                  }`}
                >
                  DOI: {inspectedPaper.doi} <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              {!inspectedPaper.filename.endsWith('_abstract.txt') && !inspectedPaper.filename.endsWith('_demo.pdf') && (
                <a
                  href={`/api/papers/${inspectedPaper.paper_id}/pdf`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-700 text-white hover:bg-emerald-600"
                >
                  Open PDF Binary <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Workspace Create Modal */}
      {wsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
          <form onSubmit={handleCreateWorkspace} className={`${cardCls} w-full max-w-md p-6 space-y-4 animate-fade-up`}>
            <h3 className="text-lg font-bold">New Research Workspace</h3>
            <div>
              <label className="block text-xs font-medium mb-1.5">Workspace Name</label>
              <input
                className={inputCls}
                value={newWsName}
                onChange={(e) => setNewWsName(e.target.value)}
                placeholder="e.g., Clinical Federated Learning"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5">Research Domain</label>
              <input
                className={inputCls}
                value={newWsDomain}
                onChange={(e) => setNewWsDomain(e.target.value)}
                placeholder="e.g., Biomedical AI"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setWsModalOpen(false)}
                className={`px-4 py-2 rounded-xl text-xs font-medium ${dark ? 'hover:bg-white/10' : 'hover:bg-slate-100'}`}
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-700 text-white hover:bg-emerald-600">
                Create Workspace
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Top Glass Header */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-xl ${
          dark ? 'border-white/10 bg-[#070b12]/85' : 'border-slate-200/80 bg-white/85'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-700 to-teal-500 flex items-center justify-center text-white font-extrabold text-sm shadow-md shadow-emerald-700/20 shrink-0">
              RG
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm sm:text-base tracking-tight truncate flex items-center gap-2">
                Scientific Research Gap Finder
                <span
                  className={`hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono ${
                    wsConnected
                      ? dark
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  <Radio className={`w-2.5 h-2.5 ${wsConnected ? 'animate-pulse' : ''}`} />
                  {wsConnected ? `LIVE · ${health?.realtime_clients || 1}` : 'SYNCING'}
                </span>
              </div>
              <p className={`text-[11px] truncate ${mutedCls}`}>
                Evidence-led RAG Literature Intelligence · {health?.llm_enabled ? `${health.llm_provider}` : 'Hybrid Retrieval Mode'}
              </p>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {/* Workspace Selector */}
            <div className="hidden md:flex items-center gap-1.5">
              <select
                value={workspaceId}
                onChange={(e) => {
                  setWorkspaceId(e.target.value);
                  setActiveReport(null);
                  setSelectedPaperIds([]);
                }}
                className={selectCls}
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.paper_count})
                  </option>
                ))}
              </select>
              <button
                onClick={() => setWsModalOpen(true)}
                className={`p-1.5 rounded-xl border ${dark ? 'border-white/12 hover:bg-white/5' : 'border-slate-200 hover:bg-slate-100'}`}
                title="Create Workspace"
              >
                <FolderPlus className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={() => setCmdOpen(true)}
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs border transition ${
                dark ? 'border-white/12 bg-white/5 text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Command className="w-3.5 h-3.5" />
              <kbd className="text-[10px] font-mono opacity-70">Ctrl+K</kbd>
            </button>

            <button
              onClick={() => setMobileModalOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                dark
                  ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mobile App</span>
            </button>

            <button
              onClick={() => setDark((d) => !d)}
              className={`p-2 rounded-xl border ${dark ? 'border-white/12 hover:bg-white/5' : 'border-slate-200 hover:bg-slate-100'}`}
              title="Toggle Light / Dark Theme"
            >
              {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>
          </div>
        </div>

        {/* Navigation Pill Bar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-1.5 overflow-x-auto border-t border-black/5 dark:border-white/5">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                  active
                    ? dark
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                      : 'bg-emerald-700 text-white shadow-sm'
                    : dark
                    ? 'text-slate-300 hover:bg-white/5'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {typeof item.badge === 'number' && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                      active
                        ? dark
                          ? 'bg-emerald-400/20 text-emerald-200'
                          : 'bg-white/20 text-white'
                        : dark
                        ? 'bg-white/10 text-slate-300'
                        : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6">
        {/* ─── TAB 1: RESEARCH STUDIO ──────────────────────────────────────────── */}
        {tab === 'discover' && (
          <div className="space-y-6 animate-fade-up">
            {/* Editorial Hero + Stats */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className={`${cardCls} lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden`}>
                <div className="space-y-3 max-w-2xl">
                  <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest ${accentTextCls}`}>
                    <Compass className="w-3.5 h-3.5" /> Retrieval-Augmented Literature Analysis
                  </span>
                  <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.12]">
                    Find what the literature{' '}
                    <span className={`font-serif-editorial italic font-normal text-4xl sm:text-5xl ${accentTextCls}`}>
                      hasn&apos;t answered yet.
                    </span>
                  </h1>
                  <p className={`text-xs sm:text-sm leading-relaxed ${mutedCls}`}>
                    Upload scientific PDFs or import live papers from arXiv &amp; OpenAlex. Compare methodologies, extract
                    cross-paper limitations, and generate evidence-linked candidate research gaps.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 mt-6">
                  {papers.length === 0 && (
                    <button
                      onClick={handleSeedDemo}
                      disabled={seedingDemo}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-700 text-white hover:bg-emerald-600 shadow-md shadow-emerald-700/20 transition"
                    >
                      {seedingDemo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                      1-Click Load 4 Demo Papers
                    </button>
                  )}
                  <button
                    onClick={() => setTab('corpus')}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold border transition ${
                      dark ? 'border-white/15 bg-white/5 hover:border-emerald-400/40' : 'border-slate-200 bg-white hover:border-emerald-600'
                    }`}
                  >
                    <Upload className={`w-3.5 h-3.5 ${accentTextCls}`} /> Upload PDFs / Search arXiv
                  </button>
                  <button
                    onClick={() => setTab('copilot')}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold border transition ${
                      dark ? 'border-white/15 bg-white/5 hover:border-cyan-400/40' : 'border-slate-200 bg-white hover:border-sky-600'
                    }`}
                  >
                    <Bot className={`w-3.5 h-3.5 ${dark ? 'text-cyan-400' : 'text-sky-700'}`} /> Ask Copilot
                  </button>
                </div>
              </div>

              <div className="lg:col-span-4 grid grid-cols-2 gap-3">
                {[
                  { label: 'Indexed Papers', val: papers.length, icon: <FileText className="w-4 h-4 text-sky-600" /> },
                  { label: 'Vector Chunks', val: health?.indexed_chunks ?? 0, icon: <Layers className="w-4 h-4 text-emerald-600" /> },
                  { label: 'Saved Gaps', val: bookmarks.length, icon: <Bookmark className="w-4 h-4 text-amber-600" /> },
                  { label: 'Past Reports', val: reports.length, icon: <Activity className="w-4 h-4 text-violet-600" /> },
                ].map((kpi) => (
                  <div key={kpi.label} className={`${cardCls} p-4 flex flex-col justify-between`}>
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-medium ${mutedCls}`}>{kpi.label}</span>
                      {kpi.icon}
                    </div>
                    <div className="text-2xl font-extrabold font-mono mt-2">{kpi.val}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Analysis Input Card */}
            <section className={`${cardCls} p-6 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold">Research Topic &amp; Gap Discovery Pipeline</h2>
                  <p className={`text-xs ${mutedCls}`}>
                    {papers.length === 0
                      ? 'Load the 4 curated demo papers above or upload PDFs in Literature & ArXiv to begin.'
                      : `Searching across ${selectedPaperIds.length || papers.length} of ${papers.length} indexed paper(s)`}
                  </p>
                </div>
                {reports.length > 0 && (
                  <select
                    value={activeReport?.report_id || ''}
                    onChange={async (e) => {
                      if (!e.target.value) return;
                      const r = await api.research.getReport(e.target.value);
                      setActiveReport(r);
                    }}
                    className={selectCls}
                  >
                    {reports.map((r) => (
                      <option key={r.report_id} value={r.report_id}>
                        Saved Report: {r.topic.slice(0, 38)} ({r.gap_count} gaps)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  'Explainable federated learning under non-IID clinical domain shift',
                  'Lightweight edge Vision Transformers for low-resource crop pathology',
                  'Counterfactual clinical RAG latency and missing modality bottlenecks',
                ].map((sample) => (
                  <button
                    key={sample}
                    onClick={() => setTopic(sample)}
                    className={`px-3 py-1 rounded-full text-[11px] border transition ${
                      dark
                        ? 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-emerald-400/40'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-600'
                    }`}
                  >
                    ✦ {sample}
                  </button>
                ))}
              </div>

              <textarea
                rows={3}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Enter your research topic or question..."
                className={inputCls}
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-xs flex items-center gap-2">
                    <span className={mutedCls}>Evidence Passages:</span>
                    <select value={topK} onChange={(e) => setTopK(Number(e.target.value))} className={selectCls}>
                      {[8, 14, 20, 30].map((k) => (
                        <option key={k} value={k}>
                          Top {k}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs flex items-center gap-2">
                    <span className={mutedCls}>Analysis Focus:</span>
                    <select value={focusMode} onChange={(e) => setFocusMode(e.target.value as any)} className={selectCls}>
                      <option value="balanced">Balanced Synthesis</option>
                      <option value="limitations">Limitations &amp; Contradictions</option>
                      <option value="methodology">Methodology &amp; Architectures</option>
                      <option value="datasets">Datasets &amp; Benchmarks</option>
                    </select>
                  </label>
                </div>

                <button
                  onClick={handleAnalyze}
                  disabled={analyzing || papers.length === 0}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-700 text-white hover:bg-emerald-600 disabled:opacity-40 transition shadow-md shadow-emerald-700/20"
                >
                  {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {analyzing ? 'Analyzing Literature…' : 'Find Research Gaps'}
                  {!analyzing && <ArrowRight className="w-4 h-4" />}
                </button>
              </div>

              {/* 6-Step Conceptual Pipeline Progress */}
              {(analyzing || pipelineStage) && (
                <div
                  className={`p-4 rounded-xl border space-y-3 ${
                    dark ? 'border-emerald-500/25 bg-emerald-500/5' : 'border-emerald-200 bg-emerald-50/70'
                  }`}
                >
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                    {PIPELINE_STEPS.map((st, sIdx) => {
                      const done = activeStageId === 'complete' || (activeStageIndex > sIdx && activeStageIndex !== -1);
                      const current = activeStageId === st.id;
                      return (
                        <div
                          key={st.id}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 ${
                            done
                              ? dark
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                : 'border-emerald-300 bg-emerald-100 text-emerald-800'
                              : current
                              ? dark
                                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-300 animate-pulse'
                                : 'border-sky-300 bg-sky-100 text-sky-800 animate-pulse'
                              : dark
                              ? 'border-white/10 opacity-45'
                              : 'border-slate-200 bg-white opacity-55'
                          }`}
                        >
                          {done ? <CheckCircle2 className="w-3 h-3 shrink-0" /> : <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />}
                          <span className="truncate">{st.label}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-semibold ${accentTextCls}`}>{pipelineStage?.title}</span>
                    <span className="font-mono font-bold">{pipelineProgress}%</span>
                  </div>
                  <div className={`w-full h-1.5 rounded-full overflow-hidden ${dark ? 'bg-black/30' : 'bg-emerald-200/70'}`}>
                    <div
                      className="h-full bg-gradient-to-r from-emerald-600 to-teal-400 transition-all duration-300"
                      style={{ width: `${pipelineProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </section>

            {/* Active Report Output */}
            {activeReport && (
              <div className="space-y-6 animate-fade-up">
                {/* Export Toolbar */}
                <div className={`${cardCls} p-5 flex flex-wrap items-center justify-between gap-4`}>
                  <div className="space-y-0.5">
                    <div className={`text-xs font-mono font-semibold ${accentTextCls}`}>
                      REPORT · {activeReport.mode.toUpperCase()} · {activeReport.duration_ms} ms ·{' '}
                      {activeReport.papers_analyzed} paper(s)
                    </div>
                    <h3 className="text-lg font-extrabold">{activeReport.topic}</h3>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`/api/research/report/${activeReport.report_id}/pdf`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-700 text-white hover:bg-emerald-600"
                    >
                      <Download className="w-3.5 h-3.5" /> PDF
                    </a>
                    <a
                      href={`/api/research/report/${activeReport.report_id}/docx`}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                        dark ? 'border-white/15 hover:border-sky-400' : 'border-slate-200 hover:border-sky-500'
                      }`}
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-sky-600" /> DOCX
                    </a>
                    <a
                      href={`/api/research/report/${activeReport.report_id}/markdown`}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                        dark ? 'border-white/15 hover:border-emerald-400' : 'border-slate-200 hover:border-emerald-600'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5 text-emerald-600" /> .MD
                    </a>
                    <a
                      href={`/api/research/report/${activeReport.report_id}/latex`}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                        dark ? 'border-white/15 hover:border-violet-400' : 'border-slate-200 hover:border-violet-500'
                      }`}
                    >
                      <FileCode2 className="w-3.5 h-3.5 text-violet-600" /> .TEX
                    </a>
                    <a
                      href={`/api/research/bibtex?workspace_id=${encodeURIComponent(workspaceId)}`}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                        dark ? 'border-white/15 hover:border-amber-400' : 'border-slate-200 hover:border-amber-500'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5 text-amber-600" /> .BIB
                    </a>
                  </div>
                </div>

                {/* Caution Notice */}
                <div
                  className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2.5 ${
                    dark
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0 text-amber-600" />
                  <span>{activeReport.validation_warning}</span>
                </div>

                {/* Synthesis + Themes */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <div className={`${cardCls} lg:col-span-2 p-6 space-y-2.5`}>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Sparkles className={`w-4 h-4 ${accentTextCls}`} /> Literature Synthesis
                    </h3>
                    <p className={`text-xs sm:text-sm leading-relaxed ${bodyTextCls}`}>{activeReport.synthesis}</p>
                  </div>
                  <div className={`${cardCls} p-6 space-y-3`}>
                    <h3 className="text-sm font-bold">Recurring Themes</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {(activeReport.themes || []).map((t, i) => (
                        <span
                          key={i}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                            dark
                              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          }`}
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Methodologies & Limitations */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className={`${cardCls} p-6 space-y-3`}>
                    <h3 className={`text-sm font-bold ${dark ? 'text-cyan-400' : 'text-sky-700'}`}>
                      Methodologies Across Corpus
                    </h3>
                    <ul className="space-y-2 text-xs leading-relaxed">
                      {(activeReport.methodologies || []).map((m, i) => (
                        <li key={i} className={`${subCardCls} p-3 ${bodyTextCls}`}>
                          {m}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className={`${cardCls} p-6 space-y-3`}>
                    <h3 className={`text-sm font-bold ${dark ? 'text-amber-400' : 'text-amber-700'}`}>
                      Identified Limitations &amp; Challenges
                    </h3>
                    <ul className="space-y-2 text-xs leading-relaxed">
                      {(activeReport.limitations || []).map((l, i) => (
                        <li key={i} className={`${subCardCls} p-3 ${bodyTextCls}`}>
                          {l}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Candidate Research Gaps */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-extrabold">
                      Candidate Research Gaps ({activeReport.candidate_gaps.length})
                    </h3>
                    <button
                      onClick={() => setTab('graph')}
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${accentTextCls} hover:underline`}
                    >
                      <Network className="w-4 h-4" /> Explore Knowledge Graph &amp; Radar →
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    {activeReport.candidate_gaps.map((gap, idx) => {
                      const nov = noveltyResults[idx];
                      return (
                        <div key={idx} className={`${cardCls} p-6 space-y-4`}>
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold ${
                                    dark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  }`}
                                >
                                  GAP #{idx + 1}
                                </span>
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                    gap.confidence === 'High'
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                      : gap.confidence === 'Medium'
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                                      : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                                  }`}
                                >
                                  {gap.confidence} Confidence
                                </span>
                              </div>
                              <h4 className="text-base sm:text-lg font-bold">{gap.title}</h4>
                            </div>

                            <div className="flex flex-wrap gap-2">
                              <button
                                onClick={() => handleNoveltyCheck(idx, gap)}
                                disabled={noveltyLoading[idx]}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                                  dark
                                    ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20'
                                    : 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'
                                }`}
                              >
                                {noveltyLoading[idx] ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                                Live Novelty Check
                              </button>
                              <button
                                onClick={() => handleBookmarkGap(idx, gap)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                                  dark
                                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                                    : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                }`}
                              >
                                <Bookmark className="w-3.5 h-3.5" /> Save Gap
                              </button>
                            </div>
                          </div>

                          {/* Circular Score Rings */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <ScoreRing label="Novelty" value={gap.novelty_score || 75} color="#0d9488" dark={dark} />
                            <ScoreRing label="Feasibility" value={gap.feasibility_score || 72} color="#0284c7" dark={dark} />
                            <ScoreRing label="Research Impact" value={gap.impact_score || 80} color="#7c3aed" dark={dark} />
                          </div>

                          <p className={`text-xs sm:text-sm leading-relaxed ${bodyTextCls}`}>{gap.description}</p>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            <div className={`${subCardCls} p-3.5`}>
                              <div className={`font-bold mb-1 ${accentTextCls}`}>Possible Research Question</div>
                              <p className={bodyTextCls}>{gap.possible_research_question}</p>
                            </div>
                            <div className={`${subCardCls} p-3.5`}>
                              <div className={`font-bold mb-1 ${dark ? 'text-cyan-400' : 'text-sky-700'}`}>Suggested Methodology</div>
                              <p className={bodyTextCls}>{gap.suggested_method}</p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={mutedCls}>Evidence Citations:</span>
                              {(gap.evidence_ids || []).map((eid) => (
                                <button
                                  key={eid}
                                  onClick={() => {
                                    setHighlightedEvId(eid);
                                    document.getElementById(`ev-${eid}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                  }}
                                  className={`px-2 py-0.5 rounded-md font-mono font-semibold transition ${
                                    dark
                                      ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/30'
                                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                                  }`}
                                >
                                  [{eid}]
                                </button>
                              ))}
                            </div>
                            <span className={`text-[11px] ${mutedCls}`}>
                              <b>Counter-evidence:</b> {gap.counter_evidence}
                            </span>
                          </div>

                          {nov && (
                            <div
                              className={`p-4 rounded-xl border space-y-2 ${
                                dark ? 'border-cyan-500/30 bg-cyan-500/5' : 'border-sky-200 bg-sky-50/70'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className={`font-bold ${dark ? 'text-cyan-300' : 'text-sky-800'}`}>
                                  External Scholarly Check: {nov.saturation_status}
                                </span>
                                <span className="font-mono text-[11px]">
                                  {nov.recent_matches_count} recent (2023+) / {nov.total_matches_checked} hits
                                </span>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {nov.related_publications.slice(0, 4).map((pub, pi) => (
                                  <a
                                    key={pi}
                                    href={pub.url || pub.pdf_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className={`p-2.5 rounded-lg border text-[11px] flex items-start justify-between gap-2 ${
                                      dark
                                        ? 'border-white/10 bg-black/25 hover:border-cyan-400/50'
                                        : 'border-slate-200 bg-white hover:border-sky-400'
                                    }`}
                                  >
                                    <div>
                                      <div className="font-semibold line-clamp-1">{pub.title}</div>
                                      <div className={mutedCls}>
                                        {pub.year || 'N/A'} · {pub.source.toUpperCase()} · {pub.citation_count} citations
                                      </div>
                                    </div>
                                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-sky-600" />
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Retrieved Evidence */}
                <div className={`${cardCls} p-6 space-y-3`}>
                  <h3 className="text-base font-bold">Retrieved Evidence Passages ({activeReport.evidence.length})</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {activeReport.evidence.map((ev) => (
                      <div
                        id={`ev-${ev.evidence_id}`}
                        key={ev.evidence_id}
                        className={`p-4 rounded-xl border transition ${
                          highlightedEvId === ev.evidence_id
                            ? dark
                              ? 'border-emerald-400 bg-emerald-500/10 ring-2 ring-emerald-500/30'
                              : 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500/20'
                            : dark
                            ? 'border-white/10 bg-white/[0.02]'
                            : 'border-slate-200 bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
                          <span className={`font-bold font-mono ${accentTextCls}`}>
                            [{ev.evidence_id}] Page {ev.page} · {ev.section}
                          </span>
                          <span className="font-mono opacity-75">Score {ev.score}</span>
                        </div>
                        <div className="text-xs font-bold mb-1 line-clamp-1">{ev.paper_title}</div>
                        <p className={`text-xs leading-relaxed line-clamp-5 ${mutedCls}`}>{ev.text}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── TAB 2: CORPUS & ARXIV SEARCH ────────────────────────────────────── */}
        {tab === 'corpus' && (
          <div className="space-y-6 animate-fade-up">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Upload */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  if (e.dataTransfer.files?.length) handleFilesUpload(e.dataTransfer.files);
                }}
                className={`${cardCls} p-6 flex flex-col justify-between ${dragActive ? 'ring-2 ring-emerald-500' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold mb-1">Upload Research PDFs</h2>
                    <p className={`text-xs ${mutedCls}`}>
                      Extracts text (with OCR fallback for scanned PDFs), detects sections, and indexes embeddings.
                    </p>
                  </div>
                  <button
                    onClick={handleSeedDemo}
                    disabled={seedingDemo}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border ${
                      dark
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    {seedingDemo ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                    Load Demo Papers
                  </button>
                </div>
                <label
                  className={`mt-4 h-36 rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-2 cursor-pointer transition ${
                    dark
                      ? 'border-emerald-500/35 bg-emerald-500/[0.04] hover:bg-emerald-500/10'
                      : 'border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50'
                  }`}
                >
                  {uploading ? <Loader2 className={`w-6 h-6 animate-spin ${accentTextCls}`} /> : <Upload className={`w-6 h-6 ${accentTextCls}`} />}
                  <span className={`text-xs font-semibold ${accentTextCls}`}>
                    {uploading ? 'Extracting & indexing PDF chunks…' : 'Drop PDF files here or click to browse'}
                  </span>
                  <span className={`text-[11px] ${mutedCls}`}>Multi-file upload · Max 50 MB each</span>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) handleFilesUpload(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              {/* Live arXiv + OpenAlex Search */}
              <div className={`${cardCls} p-6 space-y-4`}>
                <div>
                  <h2 className="text-base font-bold flex items-center gap-2">
                    <Globe className={`w-4 h-4 ${dark ? 'text-cyan-400' : 'text-sky-700'}`} /> Live arXiv &amp; OpenAlex Search
                  </h2>
                  <p className={`text-xs ${mutedCls}`}>
                    Search published papers online and import them into your workspace corpus with 1 click.
                  </p>
                </div>
                <form onSubmit={handleScholarlySearch} className="flex flex-wrap gap-2">
                  <input
                    className={`${inputCls} flex-1 min-w-[200px]`}
                    value={scholarlyQuery}
                    onChange={(e) => setScholarlyQuery(e.target.value)}
                    placeholder="Search e.g. 'explainable vision transformers'"
                  />
                  <select value={scholarlySource} onChange={(e) => setScholarlySource(e.target.value as any)} className={selectCls}>
                    <option value="all">All Sources</option>
                    <option value="arxiv">arXiv</option>
                    <option value="openalex">OpenAlex</option>
                  </select>
                  <button
                    type="submit"
                    disabled={searchingScholarly}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 text-white hover:bg-sky-500"
                  >
                    {searchingScholarly ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                    Search
                  </button>
                </form>

                {scholarlyResults.length > 0 && (
                  <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                    {scholarlyResults.map((item) => (
                      <div key={item.id} className={`${subCardCls} p-3 text-xs flex items-start justify-between gap-3`}>
                        <div className="min-w-0">
                          <div className="font-semibold line-clamp-1">{item.title}</div>
                          <div className={`text-[11px] ${mutedCls} line-clamp-1`}>
                            {item.authors} · {item.year || 'N/A'} · {item.source.toUpperCase()}
                            {item.citation_count > 0 ? ` · ${item.citation_count} cites` : ''}
                          </div>
                        </div>
                        <button
                          onClick={() => handleIngestScholarly(item)}
                          disabled={ingestingId === item.id}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-700 text-white hover:bg-emerald-600"
                        >
                          {ingestingId === item.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                          Import
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Indexed Papers List */}
            <div className={`${cardCls} p-6 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold">Indexed Papers ({papers.length}) — Click any title to inspect</h3>
                <a
                  href={`/api/research/bibtex?workspace_id=${encodeURIComponent(workspaceId)}`}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                    dark ? 'border-white/15 hover:border-emerald-400' : 'border-slate-200 hover:border-emerald-600'
                  }`}
                >
                  <Download className={`w-3.5 h-3.5 ${accentTextCls}`} /> Export BibTeX
                </a>
              </div>

              {papers.length === 0 ? (
                <p className={`text-xs ${mutedCls}`}>No papers indexed in this workspace yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {papers.map((p) => {
                    const isChecked = selectedPaperIds.includes(p.paper_id);
                    return (
                      <div key={p.paper_id} className={`${subCardCls} p-4 space-y-2 transition`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() =>
                                setSelectedPaperIds((prev) =>
                                  prev.includes(p.paper_id) ? prev.filter((id) => id !== p.paper_id) : [...prev, p.paper_id],
                                )
                              }
                              className="mt-1 accent-emerald-600 cursor-pointer"
                            />
                            <button onClick={() => setInspectedPaper(p)} className="text-left">
                              <div className="text-sm font-bold leading-snug hover:underline">{p.title}</div>
                              <div className={`text-[11px] ${mutedCls} mt-0.5`}>
                                {p.authors} {p.year ? `(${p.year})` : ''} · {p.pages}p · {p.chunks} chunks
                              </div>
                            </button>
                          </div>
                          <button
                            onClick={async () => {
                              await api.papers.remove(p.paper_id);
                              showToast('Paper removed');
                              refreshWorkspaceData(workspaceId);
                            }}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                            title="Remove paper"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {p.sections && Object.keys(p.sections).length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {Object.entries(p.sections).slice(0, 5).map(([sec, cnt]) => (
                              <span
                                key={sec}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-mono border ${
                                  dark ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200'
                                }`}
                              >
                                {sec}: {cnt}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center justify-between text-[11px] pt-1">
                          <span className={`uppercase font-mono font-semibold ${accentTextCls}`}>{p.source_type}</span>
                          <button onClick={() => setInspectedPaper(p)} className={`font-semibold hover:underline ${dark ? 'text-cyan-400' : 'text-sky-700'}`}>
                            Inspect details →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── TAB 3: VISUAL ANALYTICS ──────────────────────────────────────────── */}
        {tab === 'graph' && (
          <div className="space-y-6 animate-fade-up">
            {!activeReport?.knowledge_graph ? (
              <div className={`${cardCls} p-10 text-center space-y-3`}>
                <Network className={`w-10 h-10 mx-auto ${accentTextCls}`} />
                <h3 className="text-base font-bold">No Visual Analytics Generated Yet</h3>
                <p className={`text-xs ${mutedCls}`}>
                  Run a gap analysis in Research Studio to generate the interactive Knowledge Graph, Priority Matrix, and Radar Profile.
                </p>
                <button
                  onClick={() => setTab('discover')}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-700 text-white"
                >
                  Go to Research Studio
                </button>
              </div>
            ) : (
              <>
                <div className={`${cardCls} p-6`}>
                  <h2 className="text-base font-bold mb-1">Interactive Research Knowledge Graph</h2>
                  <p className={`text-xs mb-4 ${mutedCls}`}>
                    Visualizes citation &amp; conceptual relationships across your topic, papers, themes, methods, and candidate gaps.
                  </p>
                  <KnowledgeGraph
                    nodes={activeReport.knowledge_graph.nodes}
                    edges={activeReport.knowledge_graph.edges}
                    dark={dark}
                  />
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <GapMatrixChart gaps={activeReport.candidate_gaps} dark={dark} />
                  <GapRadarChart gaps={activeReport.candidate_gaps} dark={dark} />
                </div>
              </>
            )}

            <TrendTimeline data={trendData} dark={dark} />

            <ComparisonMatrix
              rows={comparisonRows}
              dark={dark}
              onSelectPaper={(pid) => {
                const match = papers.find((p) => p.paper_id === pid);
                if (match) setInspectedPaper(match);
              }}
            />
          </div>
        )}

        {/* ─── TAB 4: GROUNDED COPILOT CHAT ─────────────────────────────────────── */}
        {tab === 'copilot' && (
          <div className={`${cardCls} flex flex-col h-[74vh] animate-fade-up`}>
            <div className={`p-4 border-b flex items-center justify-between ${dark ? 'border-white/10' : 'border-slate-200'}`}>
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Bot className={`w-4 h-4 ${accentTextCls}`} /> Grounded RAG Research Copilot
                </h2>
                <p className={`text-[11px] ${mutedCls}`}>
                  Answers strictly from your {papers.length} indexed paper(s) with verifiable page citations.
                </p>
              </div>
              <button
                onClick={async () => {
                  await api.chat.clear(workspaceId);
                  setChatMessages([]);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs border ${dark ? 'border-white/10 hover:bg-white/5' : 'border-slate-200 hover:bg-slate-100'}`}
              >
                Clear History
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {chatMessages.length === 0 && (
                <div className="py-10 text-center space-y-3">
                  <p className={`text-xs ${mutedCls}`}>Ask a question across your indexed papers:</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {[
                      'What evaluation datasets are missing across these papers?',
                      'Compare the main limitations reported in the corpus.',
                      'Which methodology appears most feasible for edge deployment?',
                    ].map((q) => (
                      <button
                        key={q}
                        onClick={() => setChatInput(q)}
                        className={`px-3 py-1.5 rounded-full text-xs border ${
                          dark
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {chatMessages.map((msg) => (
                <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-2xl rounded-2xl px-4 py-3 text-xs sm:text-sm space-y-2 ${
                      msg.role === 'user'
                        ? 'bg-emerald-700 text-white font-medium'
                        : dark
                        ? 'bg-white/[0.04] border border-white/10 text-slate-200'
                        : 'bg-slate-100 border border-slate-200 text-slate-800'
                    }`}
                  >
                    <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                    {msg.citations?.length > 0 && (
                      <div className={`pt-2 border-t space-y-1.5 ${dark ? 'border-white/10' : 'border-slate-200'}`}>
                        <div className={`text-[10px] uppercase tracking-wider font-bold ${accentTextCls}`}>
                          Grounded Citations
                        </div>
                        {msg.citations.slice(0, 4).map((c) => (
                          <div key={c.evidence_id} className="text-[11px] opacity-90">
                            <span className={`font-mono font-bold ${dark ? 'text-cyan-400' : 'text-sky-700'}`}>[{c.evidence_id}]</span>{' '}
                            <b>{c.paper_title}</b> (p.{c.page}, {c.section})
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={handleSendChat} className={`p-4 border-t flex gap-2 ${dark ? 'border-white/10' : 'border-slate-200'}`}>
              <input
                className={`${inputCls} flex-1`}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask a question grounded in your workspace papers..."
              />
              <button
                type="submit"
                disabled={chatSending}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-700 text-white hover:bg-emerald-600 disabled:opacity-40 inline-flex items-center gap-1.5"
              >
                {chatSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Ask
              </button>
            </form>
          </div>
        )}

        {/* ─── TAB 5: GAP TRACKER KANBAN ────────────────────────────────────────── */}
        {tab === 'bookmarks' && (
          <div className="space-y-4 animate-fade-up">
            <div>
              <h2 className="text-lg font-extrabold">Saved Research Gaps Tracker</h2>
              <p className={`text-xs ${mutedCls}`}>
                Organize candidate gaps through literature validation and active study execution.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {(['candidate', 'validated', 'in_progress', 'archived'] as const).map((col) => {
                const colItems = bookmarks.filter((b) => b.status === col);
                return (
                  <div key={col} className={`${cardCls} p-4 space-y-3`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider">{col.replace('_', ' ')}</span>
                      <span className={`text-xs font-mono px-2 py-0.5 rounded-full ${dark ? 'bg-white/10' : 'bg-slate-100'}`}>
                        {colItems.length}
                      </span>
                    </div>
                    {colItems.length === 0 ? (
                      <p className={`text-[11px] ${mutedCls}`}>No gaps here yet.</p>
                    ) : (
                      colItems.map((b) => (
                        <div key={b.id} className={`${subCardCls} p-3 space-y-2 text-xs`}>
                          <div className="font-bold leading-snug">{b.title}</div>
                          <div className={`text-[11px] font-mono font-semibold ${accentTextCls}`}>
                            N:{b.novelty_score} · F:{b.feasibility_score} · I:{b.impact_score}
                          </div>
                          <select
                            value={b.status}
                            onChange={async (e) => {
                              await api.bookmarks.update(b.id, { status: e.target.value });
                              refreshWorkspaceData(workspaceId);
                            }}
                            className={`${selectCls} w-full`}
                          >
                            <option value="candidate">Candidate</option>
                            <option value="validated">Validated</option>
                            <option value="in_progress">In Progress</option>
                            <option value="archived">Archived</option>
                          </select>
                          <button
                            onClick={async () => {
                              await api.bookmarks.remove(b.id);
                              refreshWorkspaceData(workspaceId);
                            }}
                            className="text-[11px] text-rose-500 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ─── TAB 6: EVALUATION LAB ────────────────────────────────────────────── */}
        {tab === 'eval' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-fade-up">
            <div className={`${cardCls} lg:col-span-7 p-6 space-y-4`}>
              <div>
                <h2 className="text-base font-bold">Retrieval Evaluation Lab (Semantic vs. Hybrid + MMR)</h2>
                <p className={`text-xs ${mutedCls}`}>
                  Benchmark dense-only retrieval against BM25 + Semantic + Section-Boosted MMR diversity.
                </p>
              </div>
              <div className="flex gap-2">
                <input
                  className={`${inputCls} flex-1`}
                  value={evalQuery}
                  onChange={(e) => setEvalQuery(e.target.value)}
                  placeholder="Benchmark query e.g. 'dataset bias and generalization limitations'"
                />
                <button
                  onClick={handleRunEval}
                  disabled={evalLoading}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-700 text-white hover:bg-emerald-600"
                >
                  {evalLoading ? 'Running…' : 'Run Benchmark'}
                </button>
              </div>

              {evalData && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  {[
                    { name: 'Semantic Only', d: evalData.semantic_only, accent: dark ? 'text-slate-300' : 'text-slate-700' },
                    { name: 'Hybrid + BM25 + MMR', d: evalData.hybrid_mmr, accent: accentTextCls },
                  ].map((col) => (
                    <div key={col.name} className={`${subCardCls} p-4 space-y-2`}>
                      <div className={`text-xs font-bold ${col.accent}`}>{col.name}</div>
                      <div className="grid grid-cols-3 gap-2 text-center font-mono">
                        <div>
                          <div className="text-lg font-bold">{col.d.avg_score}</div>
                          <div className={`text-[10px] ${mutedCls}`}>Avg Score</div>
                        </div>
                        <div>
                          <div className="text-lg font-bold">{col.d.unique_papers}</div>
                          <div className={`text-[10px] ${mutedCls}`}>Papers</div>
                        </div>
                        <div>
                          <div className="text-lg font-bold">{col.d.latency_ms}ms</div>
                          <div className={`text-[10px] ${mutedCls}`}>Latency</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`${cardCls} lg:col-span-5 p-6 space-y-3`}>
              <h2 className="text-base font-bold flex items-center gap-2">
                <Activity className={`w-4 h-4 ${accentTextCls}`} /> Real-Time Activity Stream
              </h2>
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {activities.length === 0 ? (
                  <p className={`text-xs ${mutedCls}`}>No events recorded yet.</p>
                ) : (
                  activities.map((a) => (
                    <div key={a.id} className={`${subCardCls} p-2.5 text-xs`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{a.title}</span>
                        <span className={`text-[10px] font-mono ${accentTextCls}`}>{a.event_type}</span>
                      </div>
                      {a.detail && <div className={`text-[11px] ${mutedCls} mt-0.5`}>{a.detail}</div>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
