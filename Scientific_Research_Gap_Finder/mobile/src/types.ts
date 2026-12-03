export interface Workspace {
  id: string;
  name: string;
  domain: string;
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
  pages: number;
  chunks: number;
  source_type: string;
  sections: Record<string, number>;
}

export interface CandidateGap {
  title: string;
  description: string;
  why_it_matters: string;
  possible_research_question: string;
  suggested_method: string;
  evidence_ids: number[];
  counter_evidence: string;
  confidence: string;
  novelty_score: number;
  feasibility_score: number;
  impact_score: number;
}

export interface EvidenceItem {
  evidence_id: number;
  paper_title: string;
  page: number;
  section: string;
  text: string;
  score: number;
}

export interface ResearchReport {
  report_id: string;
  topic: string;
  mode: string;
  duration_ms: number;
  papers_analyzed: number;
  synthesis: string;
  themes: string[];
  methodologies: string[];
  limitations: string[];
  candidate_gaps: CandidateGap[];
  evidence: EvidenceItem[];
  validation_warning: string;
}

export interface ScholarlyResult {
  id: string;
  source: string;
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

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: { evidence_id: number; paper_title: string; page: number; section: string }[];
  created_at: string;
}

export interface GapBookmark {
  id: string;
  report_id: string;
  gap_index: number;
  title: string;
  research_question: string;
  confidence: string;
  novelty_score: number;
  feasibility_score: number;
  impact_score: number;
  status: 'candidate' | 'validated' | 'in_progress' | 'archived';
}

export interface HealthInfo {
  status: string;
  indexed_chunks: number;
  total_papers: number;
  llm_enabled: boolean;
  llm_provider: string;
  realtime_clients: number;
}
