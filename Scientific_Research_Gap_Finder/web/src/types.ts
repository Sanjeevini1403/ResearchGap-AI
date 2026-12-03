export interface Workspace {
  id: string;
  name: string;
  domain: string;
  description: string;
  color: string;
  created_at: string;
  paper_count: number;
  report_count: number;
  bookmark_count: number;
}

export interface Paper {
  paper_id: string;
  workspace_id: string;
  filename: string;
  title: string;
  authors: string;
  year?: number | null;
  venue: string;
  doi: string;
  arxiv_id: string;
  abstract: string;
  pages: number;
  chunks: number;
  sections: Record<string, number>;
  source_type: string;
  citation_count: number;
  uploaded_at: string;
}

export interface EvidenceItem {
  evidence_id: number;
  paper_id: string;
  paper_title: string;
  filename: string;
  page: number;
  section: string;
  text: string;
  semantic_score: number;
  keyword_score: number;
  score: number;
}

export interface CandidateGap {
  title: string;
  description: string;
  why_it_matters: string;
  possible_research_question: string;
  suggested_method: string;
  evidence_ids: number[];
  counter_evidence: string;
  confidence: 'High' | 'Medium' | 'Low' | string;
  novelty_score: number;
  feasibility_score: number;
  impact_score: number;
  evidence_strength: number;
}

export interface GraphNode {
  id: string;
  label: string;
  full_label: string;
  type: 'topic' | 'paper' | 'theme' | 'method' | 'gap';
  weight: number;
  meta: Record<string, any>;
}

export interface GraphEdge {
  source: string;
  target: string;
  relation: string;
  weight: number;
}

export interface ResearchReport {
  report_id: string;
  workspace_id: string;
  topic: string;
  top_k: number;
  focus_mode: string;
  created_at: string;
  papers_analyzed: number;
  mode: string;
  duration_ms: number;
  synthesis: string;
  themes: string[];
  methodologies: string[];
  limitations: string[];
  datasets_detected?: string[];
  candidate_gaps: CandidateGap[];
  evidence: EvidenceItem[];
  knowledge_graph?: {
    nodes: GraphNode[];
    edges: GraphEdge[];
  };
  validation_warning: string;
}

export interface ReportSummary {
  report_id: string;
  workspace_id: string;
  topic: string;
  top_k: number;
  papers_analyzed: number;
  mode: string;
  duration_ms: number;
  created_at: string;
  gap_count: number;
  evidence_count: number;
}

export interface ScholarlyResult {
  id: string;
  source: 'arxiv' | 'openalex' | string;
  title: string;
  authors: string;
  year?: number | null;
  venue: string;
  doi: string;
  arxiv_id: string;
  abstract: string;
  pdf_url: string;
  url: string;
  citation_count: number;
}

export interface NoveltyCheckResult {
  query_used: string;
  saturation_status: string;
  novelty_verdict: string;
  recent_matches_count: number;
  total_matches_checked: number;
  related_publications: ScholarlyResult[];
}

export interface GapBookmark {
  id: string;
  workspace_id: string;
  report_id: string;
  gap_index: number;
  title: string;
  description: string;
  research_question: string;
  confidence: string;
  novelty_score: number;
  feasibility_score: number;
  impact_score: number;
  status: 'candidate' | 'validated' | 'in_progress' | 'archived';
  notes: string;
  updated_at: string;
}

export interface ChatCitation {
  evidence_id: number;
  paper_id: string;
  paper_title: string;
  page: number;
  section: string;
  score: number;
  snippet: string;
}

export interface ChatMessage {
  id: string;
  workspace_id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: ChatCitation[];
  created_at: string;
}

export interface ActivityEvent {
  id: string;
  workspace_id: string;
  event_type: string;
  title: string;
  detail: string;
  created_at: string;
}

export interface ComparisonRow {
  paper_id: string;
  title: string;
  authors: string;
  year?: number | null;
  venue: string;
  pages: number;
  chunks: number;
  citation_count: number;
  sections: Record<string, number>;
  method_highlight: string;
  limitation_highlight: string;
  datasets: string[];
}

export interface HealthInfo {
  status: string;
  version: string;
  indexed_chunks: number;
  total_papers: number;
  total_reports: number;
  llm_enabled: boolean;
  llm_provider: string;
  llm_model: string;
  embedding_backend: string;
  realtime_clients: number;
}
