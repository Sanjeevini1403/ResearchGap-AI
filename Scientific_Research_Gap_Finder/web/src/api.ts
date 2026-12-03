import type {
  ActivityEvent,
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

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({ detail: 'Unexpected server response' }));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  health: (workspaceId?: string) =>
    request<HealthInfo>(`/api/health${workspaceId ? `?workspace_id=${encodeURIComponent(workspaceId)}` : ''}`),

  networkInfo: () =>
    request<{ lan_ip: string; api_url: string; ws_url: string; localhost_url: string; active_ws_clients: number }>(
      '/api/system/network',
    ),

  workspaces: {
    list: () => request<Workspace[]>('/api/workspaces'),
    create: (payload: { name: string; domain: string; description: string; color: string }) =>
      request<Workspace>('/api/workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    remove: (id: string) => request<{ message: string }>(`/api/workspaces/${id}`, { method: 'DELETE' }),
  },

  papers: {
    list: (workspaceId: string) => request<Paper[]>(`/api/papers?workspace_id=${encodeURIComponent(workspaceId)}`),
    demoSeed: (workspaceId: string) =>
      request<{ seeded_count: number; papers: Paper[] }>(`/api/corpus/demo-seed?workspace_id=${encodeURIComponent(workspaceId)}`, {
        method: 'POST',
      }),
    comparison: (workspaceId: string) =>
      request<ComparisonRow[]>(`/api/corpus/comparison?workspace_id=${encodeURIComponent(workspaceId)}`),
    trends: (workspaceId: string) =>
      request<{
        total_papers: number;
        total_citations: number;
        timeline: { year: number; papers: number; citations: number }[];
        top_venues: { venue: string; count: number }[];
        references: { title: string; year?: number | null; doi: string; arxiv_id: string; citations: number }[];
      }>(`/api/corpus/trends?workspace_id=${encodeURIComponent(workspaceId)}`),
    upload: (file: File, workspaceId: string) => {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('workspace_id', workspaceId);
      return request<Paper>('/api/papers/upload', { method: 'POST', body: fd });
    },
    remove: (paperId: string) => request<{ message: string }>(`/api/papers/${paperId}`, { method: 'DELETE' }),
  },

  scholarly: {
    search: (query: string, source: 'all' | 'arxiv' | 'openalex' = 'all', limit = 10) =>
      request<{ query: string; source: string; count: number; results: ScholarlyResult[] }>('/api/scholarly/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, source, limit }),
      }),
    ingest: (paper: ScholarlyResult, workspaceId: string) =>
      request<Paper & { full_pdf: boolean }>('/api/scholarly/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspace_id: workspaceId,
          title: paper.title,
          authors: paper.authors,
          year: paper.year,
          venue: paper.venue,
          doi: paper.doi,
          arxiv_id: paper.arxiv_id,
          abstract: paper.abstract,
          pdf_url: paper.pdf_url,
          citation_count: paper.citation_count,
          source: paper.source,
        }),
      }),
    noveltyCheck: (gapTitle: string, researchQuestion: string, keywords: string[] = []) =>
      request<NoveltyCheckResult>('/api/scholarly/novelty-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gap_title: gapTitle, research_question: researchQuestion, keywords }),
      }),
  },

  research: {
    reports: (workspaceId: string) =>
      request<ReportSummary[]>(`/api/research/reports?workspace_id=${encodeURIComponent(workspaceId)}`),
    getReport: (reportId: string) => request<ResearchReport>(`/api/research/report/${reportId}`),
    analyzeStream: async (
      payload: { topic: string; top_k: number; workspace_id: string; paper_ids?: string[]; focus_mode: string },
      onEvent: (ev: { type: string; stage?: string; title?: string; detail?: string; progress?: number; report?: ResearchReport }) => void,
    ) => {
      const res = await fetch('/api/research/analyze/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Stream failed' }));
        throw new Error(err.detail || 'Stream failed');
      }
      const reader = res.body?.getReader();
      if (!reader) throw new Error('ReadableStream not supported');
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';
        for (const chunk of parts) {
          const line = chunk.trim();
          if (line.startsWith('data:')) {
            const jsonStr = line.slice(5).trim();
            if (jsonStr) {
              onEvent(JSON.parse(jsonStr));
            }
          }
        }
      }
    },
  },

  bookmarks: {
    list: (workspaceId: string) =>
      request<GapBookmark[]>(`/api/bookmarks?workspace_id=${encodeURIComponent(workspaceId)}`),
    create: (payload: Omit<GapBookmark, 'id' | 'updated_at'>) =>
      request<GapBookmark>('/api/bookmarks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: { status?: string; notes?: string }) =>
      request<GapBookmark>(`/api/bookmarks/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    remove: (id: string) => request<{ message: string }>(`/api/bookmarks/${id}`, { method: 'DELETE' }),
  },

  chat: {
    list: (workspaceId: string) => request<ChatMessage[]>(`/api/chat?workspace_id=${encodeURIComponent(workspaceId)}`),
    send: (workspaceId: string, question: string, topK = 8) =>
      request<{ user_message: ChatMessage; assistant_message: ChatMessage; mode: string }>('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace_id: workspaceId, question, top_k: topK }),
      }),
    clear: (workspaceId: string) =>
      request<{ message: string }>(`/api/chat?workspace_id=${encodeURIComponent(workspaceId)}`, { method: 'DELETE' }),
  },

  metrics: {
    retrieval: (query: string, workspaceId: string, topK = 10) =>
      request<any>(
        `/api/metrics/retrieval?query=${encodeURIComponent(query)}&workspace_id=${encodeURIComponent(workspaceId)}&top_k=${topK}`,
      ),
    activity: (workspaceId: string) =>
      request<ActivityEvent[]>(`/api/activity?workspace_id=${encodeURIComponent(workspaceId)}&limit=25`),
  },
};
