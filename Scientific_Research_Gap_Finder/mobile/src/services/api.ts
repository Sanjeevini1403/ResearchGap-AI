import { Platform } from 'react-native';
import type {
  ChatMessage,
  GapBookmark,
  HealthInfo,
  Paper,
  ResearchReport,
  ScholarlyResult,
  Workspace,
} from '../types';

export function defaultServerUrl(): string {
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000';
  return 'http://127.0.0.1:8000';
}

async function req<T>(baseUrl: string, path: string, options?: RequestInit): Promise<T> {
  const clean = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${clean}${path}`, options);
  const data = await res.json().catch(() => ({ detail: 'Invalid server response' }));
  if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
  return data as T;
}

export const mobileApi = {
  health: (baseUrl: string, wsId: string) =>
    req<HealthInfo>(baseUrl, `/api/health?workspace_id=${encodeURIComponent(wsId)}`),

  workspaces: (baseUrl: string) => req<Workspace[]>(baseUrl, '/api/workspaces'),

  papers: (baseUrl: string, wsId: string) =>
    req<Paper[]>(baseUrl, `/api/papers?workspace_id=${encodeURIComponent(wsId)}`),

  demoSeed: (baseUrl: string, wsId: string) =>
    req<{ seeded_count: number; papers: Paper[] }>(
      baseUrl,
      `/api/corpus/demo-seed?workspace_id=${encodeURIComponent(wsId)}`,
      { method: 'POST' },
    ),

  deletePaper: (baseUrl: string, paperId: string) =>
    req<{ message: string }>(baseUrl, `/api/papers/${paperId}`, { method: 'DELETE' }),

  uploadPdf: async (baseUrl: string, wsId: string, file: { uri: string; name: string; mimeType?: string }) => {
    const clean = baseUrl.replace(/\/+$/, '');
    const fd = new FormData();
    fd.append('workspace_id', wsId);
    fd.append('file', {
      uri: file.uri,
      name: file.name || 'paper.pdf',
      type: file.mimeType || 'application/pdf',
    } as any);
    const res = await fetch(`${clean}/api/papers/upload`, { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({ detail: 'Upload failed' }));
    if (!res.ok) throw new Error(data.detail || 'Upload failed');
    return data as Paper;
  },

  scholarlySearch: (baseUrl: string, query: string, source = 'all') =>
    req<{ results: ScholarlyResult[] }>(baseUrl, '/api/scholarly/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, source, limit: 8 }),
    }),

  scholarlyIngest: (baseUrl: string, item: ScholarlyResult, wsId: string) =>
    req<Paper & { full_pdf: boolean }>(baseUrl, '/api/scholarly/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workspace_id: wsId,
        title: item.title,
        authors: item.authors,
        year: item.year,
        venue: item.venue,
        doi: item.doi,
        arxiv_id: item.arxiv_id,
        abstract: item.abstract,
        pdf_url: item.pdf_url,
        citation_count: item.citation_count,
        source: item.source,
      }),
    }),

  analyze: (baseUrl: string, wsId: string, topic: string, topK = 14, focusMode = 'balanced') =>
    req<ResearchReport>(baseUrl, '/api/research/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace_id: wsId, topic, top_k: topK, focus_mode: focusMode }),
    }),

  reports: (baseUrl: string, wsId: string) =>
    req<{ report_id: string; topic: string; gap_count: number; created_at: string }[]>(
      baseUrl,
      `/api/research/reports?workspace_id=${encodeURIComponent(wsId)}`,
    ),

  getReport: (baseUrl: string, reportId: string) =>
    req<ResearchReport>(baseUrl, `/api/research/report/${reportId}`),

  noveltyCheck: (baseUrl: string, title: string, question: string) =>
    req<{ saturation_status: string; recent_matches_count: number; total_matches_checked: number }>(
      baseUrl,
      '/api/scholarly/novelty-check',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gap_title: title, research_question: question }),
      },
    ),

  bookmarks: (baseUrl: string, wsId: string) =>
    req<GapBookmark[]>(baseUrl, `/api/bookmarks?workspace_id=${encodeURIComponent(wsId)}`),

  saveBookmark: (baseUrl: string, payload: Record<string, any>) =>
    req<GapBookmark>(baseUrl, '/api/bookmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateBookmark: (baseUrl: string, id: string, status: string) =>
    req<GapBookmark>(baseUrl, `/api/bookmarks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }),

  chatList: (baseUrl: string, wsId: string) =>
    req<ChatMessage[]>(baseUrl, `/api/chat?workspace_id=${encodeURIComponent(wsId)}`),

  chatSend: (baseUrl: string, wsId: string, question: string) =>
    req<{ user_message: ChatMessage; assistant_message: ChatMessage }>(baseUrl, '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace_id: wsId, question, top_k: 8 }),
    }),
};
