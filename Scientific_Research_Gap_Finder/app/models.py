from typing import Literal, Optional
from pydantic import BaseModel, Field


class WorkspaceCreate(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    domain: str = Field(default="Interdisciplinary Science", max_length=80)
    description: str = Field(default="", max_length=300)
    color: str = Field(default="#10b981", max_length=20)


class AnalyzeRequest(BaseModel):
    topic: str = Field(min_length=5, max_length=1000)
    top_k: int = Field(default=14, ge=3, le=40)
    workspace_id: str = Field(default="default", max_length=64)
    paper_ids: Optional[list[str]] = None
    focus_mode: Literal["balanced", "methodology", "limitations", "datasets"] = "balanced"


class ScholarlySearchRequest(BaseModel):
    query: str = Field(min_length=2, max_length=400)
    source: Literal["all", "arxiv", "openalex"] = "all"
    limit: int = Field(default=10, ge=1, le=25)


class IngestPaperRequest(BaseModel):
    workspace_id: str = Field(default="default", max_length=64)
    title: str = Field(min_length=2, max_length=500)
    authors: str = Field(default="Unknown Authors", max_length=500)
    year: Optional[int] = None
    venue: str = Field(default="", max_length=200)
    doi: str = Field(default="", max_length=150)
    arxiv_id: str = Field(default="", max_length=80)
    abstract: str = Field(default="", max_length=6000)
    pdf_url: Optional[str] = None
    citation_count: int = Field(default=0, ge=0)
    source: str = Field(default="arxiv", max_length=40)


class NoveltyCheckRequest(BaseModel):
    gap_title: str = Field(min_length=3, max_length=300)
    research_question: str = Field(default="", max_length=600)
    keywords: list[str] = Field(default_factory=list)


class ChatRequest(BaseModel):
    workspace_id: str = Field(default="default", max_length=64)
    question: str = Field(min_length=2, max_length=1500)
    top_k: int = Field(default=8, ge=2, le=20)
    paper_ids: Optional[list[str]] = None


class BookmarkCreateRequest(BaseModel):
    workspace_id: str = Field(default="default", max_length=64)
    report_id: str = Field(min_length=1, max_length=64)
    gap_index: int = Field(ge=0)
    title: str = Field(min_length=2, max_length=400)
    description: str = Field(default="", max_length=2000)
    research_question: str = Field(default="", max_length=1000)
    confidence: str = Field(default="Medium", max_length=30)
    novelty_score: int = Field(default=70, ge=0, le=100)
    feasibility_score: int = Field(default=70, ge=0, le=100)
    impact_score: int = Field(default=75, ge=0, le=100)
    status: Literal["candidate", "validated", "in_progress", "archived"] = "candidate"
    notes: str = Field(default="", max_length=2000)


class BookmarkUpdateRequest(BaseModel):
    status: Optional[Literal["candidate", "validated", "in_progress", "archived"]] = None
    notes: Optional[str] = Field(default=None, max_length=2000)
