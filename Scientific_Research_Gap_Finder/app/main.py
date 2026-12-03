from contextlib import asynccontextmanager
import asyncio
import json
import socket
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, PlainTextResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles

from app import db
from app.config import settings
from app.models import (
    AnalyzeRequest,
    BookmarkCreateRequest,
    BookmarkUpdateRequest,
    ChatRequest,
    IngestPaperRequest,
    NoveltyCheckRequest,
    ScholarlySearchRequest,
    WorkspaceCreate,
)
from app.services.demo_corpus import build_comparison_matrix, build_corpus_trends, seed_demo_corpus
from app.services.embeddings import embedding_backend
from app.services.llm import llm_status
from app.services.pdf_processor import build_chunks, extract_pdf
from app.services.realtime import manager
from app.services.report_builder import make_report, to_bibtex, to_docx_bytes, to_latex, to_markdown, to_pdf_bytes
from app.services.research_agents import answer_research_chat, run_research_pipeline, run_research_pipeline_stream
from app.services.retrieval import evaluate_retrieval, hybrid_retrieve
from app.services.scholarly import check_gap_novelty, download_pdf, search_scholarly
from app.services.vector_store import add_chunks, count_chunks, delete_paper


@asynccontextmanager
async def lifespan(_app: FastAPI):
    print("\n" + "=" * 60)
    print("  GapPulse AI v2.0 is running!")
    print("  Open Web App : http://127.0.0.1:8000")
    print(f"  Mobile LAN   : http://{_detect_lan_ip()}:8000")
    print("=" * 60 + "\n", flush=True)
    yield


app = FastAPI(title="GapPulse AI — Scientific Research Gap Finder", version="2.0.0", lifespan=lifespan)

origins = [o.strip() for o in settings.cors_origins.split(",")] if settings.cors_origins != "*" else ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount legacy static assets + built Vite assets if present
app.mount("/static", StaticFiles(directory=str(Path(__file__).parent / "static")), name="static")
if (settings.web_dist_dir / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(settings.web_dist_dir / "assets")), name="web-assets")


def _detect_lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


@app.get("/", response_class=HTMLResponse)
def home():
    dist_index = settings.web_dist_dir / "index.html"
    if dist_index.exists():
        return dist_index.read_text(encoding="utf-8")
    return (Path(__file__).parent / "static" / "index.html").read_text(encoding="utf-8")


@app.get("/api/health")
def health(workspace_id: Optional[str] = None):
    llm = llm_status()
    papers = db.list_papers(workspace_id)
    reports = db.list_reports(workspace_id)
    return {
        "status": "ok",
        "version": "2.0.0",
        "indexed_chunks": count_chunks(workspace_id),
        "total_papers": len(papers),
        "total_reports": len(reports),
        "llm_enabled": llm["enabled"],
        "llm_provider": llm["provider"],
        "llm_model": llm["model"],
        "embedding_backend": embedding_backend(),
        "realtime_clients": manager.active_connections(),
    }


@app.get("/api/system/network")
def network_info(port: int = 8000):
    lan_ip = _detect_lan_ip()
    return {
        "lan_ip": lan_ip,
        "api_url": f"http://{lan_ip}:{port}",
        "ws_url": f"ws://{lan_ip}:{port}",
        "localhost_url": f"http://127.0.0.1:{port}",
        "active_ws_clients": manager.active_connections(),
    }


# ─── Workspaces ────────────────────────────────────────────────────────────────
@app.get("/api/workspaces")
def get_workspaces():
    return db.list_workspaces()


@app.post("/api/workspaces")
async def create_workspace(req: WorkspaceCreate):
    ws = db.create_workspace(req.name, req.domain, req.description, req.color)
    await manager.broadcast("default", "workspace.created", ws, persist_activity=True)
    return ws


@app.delete("/api/workspaces/{workspace_id}")
async def remove_workspace(workspace_id: str):
    if workspace_id == "default":
        raise HTTPException(400, "Cannot delete the default workspace.")
    ok = db.delete_workspace(workspace_id)
    if not ok:
        raise HTTPException(404, "Workspace not found.")
    await manager.broadcast("default", "workspace.deleted", {"workspace_id": workspace_id})
    return {"message": "Workspace deleted."}


# ─── Papers & Corpus Management ────────────────────────────────────────────────
@app.get("/api/papers")
def list_papers(workspace_id: Optional[str] = None):
    return db.list_papers(workspace_id)


@app.post("/api/corpus/demo-seed")
async def demo_seed(workspace_id: str = "default"):
    ws_id = db.ensure_workspace(workspace_id)
    created = seed_demo_corpus(ws_id)
    if created:
        await manager.broadcast(
            ws_id,
            "paper.indexed",
            {
                "title": f"Loaded {len(created)} curated demo papers",
                "detail": "Ready for gap analysis, knowledge graph & copilot chat",
            },
            persist_activity=True,
        )
    return {"seeded_count": len(created), "papers": db.list_papers(ws_id)}


@app.get("/api/corpus/comparison")
def corpus_comparison(workspace_id: str = "default"):
    ws_id = db.ensure_workspace(workspace_id)
    return build_comparison_matrix(ws_id)


@app.get("/api/corpus/trends")
def corpus_trends(workspace_id: str = "default"):
    ws_id = db.ensure_workspace(workspace_id)
    return build_corpus_trends(ws_id)


@app.get("/api/papers/{paper_id}")
def get_paper_detail(paper_id: str):
    paper = db.get_paper(paper_id)
    if not paper:
        raise HTTPException(404, "Paper not found.")
    return paper


@app.get("/api/papers/{paper_id}/pdf")
def serve_paper_pdf(paper_id: str):
    matches = list(settings.upload_dir.glob(f"{paper_id}_*"))
    if not matches:
        raise HTTPException(404, "PDF binary not found on disk (paper may have been abstract-indexed).")
    return FileResponse(str(matches[0]), media_type="application/pdf", filename=matches[0].name)


@app.post("/api/papers/upload")
async def upload_paper(file: UploadFile = File(...), workspace_id: str = Form(default="default")):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(400, "Only PDF files are supported.")
    ws_id = db.ensure_workspace(workspace_id)
    content = await file.read()
    if len(content) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, f"File exceeds {settings.max_upload_mb} MB.")

    paper_id = str(uuid.uuid4())
    filename = Path(file.filename).name
    destination = settings.upload_dir / f"{paper_id}_{filename}"
    destination.write_bytes(content)

    await manager.broadcast(ws_id, "paper.indexing", {"paper_id": paper_id, "filename": filename, "title": filename})

    try:
        title, pages, meta = extract_pdf(destination)
        if not pages:
            destination.unlink(missing_ok=True)
            raise HTTPException(422, "No selectable text found. Scanned PDF needs OCR.")
        chunks, sections = build_chunks(pages, paper_id, filename, title, workspace_id=ws_id)
        add_chunks(chunks)
    except HTTPException:
        raise
    except Exception as exc:
        destination.unlink(missing_ok=True)
        raise HTTPException(500, f"PDF processing failed: {exc}")

    item = {
        "paper_id": paper_id,
        "workspace_id": ws_id,
        "filename": filename,
        "title": title,
        "authors": meta.get("authors", "Unknown Authors"),
        "year": meta.get("year"),
        "venue": "",
        "doi": meta.get("doi", ""),
        "arxiv_id": meta.get("arxiv_id", ""),
        "abstract": meta.get("abstract", ""),
        "pages": len(pages),
        "chunks": len(chunks),
        "sections": sections,
        "source_type": "upload",
        "citation_count": 0,
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
    }
    db.insert_paper(item)
    await manager.broadcast(
        ws_id,
        "paper.indexed",
        {"title": f"Indexed: {title}", "detail": f"{len(pages)} pages · {len(chunks)} chunks", "paper": item},
        persist_activity=True,
    )
    return {"message": "Paper indexed successfully", **item}


@app.delete("/api/papers/{paper_id}")
async def remove_paper(paper_id: str):
    match = db.get_paper(paper_id)
    if not match:
        raise HTTPException(404, "Paper not found.")
    delete_paper(paper_id)
    db.delete_paper_record(paper_id)
    for path in settings.upload_dir.glob(f"{paper_id}_*"):
        path.unlink(missing_ok=True)
    await manager.broadcast(
        match.get("workspace_id", "default"),
        "paper.deleted",
        {"paper_id": paper_id, "title": f"Removed {match['title']}"},
        persist_activity=True,
    )
    return {"message": "Paper removed."}


# ─── Live Scholarly Discovery (arXiv + OpenAlex) ───────────────────────────────
@app.post("/api/scholarly/search")
async def scholarly_search(req: ScholarlySearchRequest):
    return await search_scholarly(req.query, source=req.source, limit=req.limit)


@app.post("/api/scholarly/ingest")
async def scholarly_ingest(req: IngestPaperRequest):
    ws_id = db.ensure_workspace(req.workspace_id)
    paper_id = str(uuid.uuid4())
    safe_slug = "".join(c if c.isalnum() else "_" for c in req.title[:40]).strip("_") or "paper"
    filename = f"{safe_slug}.pdf"
    destination = settings.upload_dir / f"{paper_id}_{filename}"

    await manager.broadcast(ws_id, "paper.indexing", {"paper_id": paper_id, "title": req.title})

    pages = []
    meta_sections = {}
    used_pdf = False
    if req.pdf_url:
        try:
            used_pdf = await download_pdf(req.pdf_url, destination)
        except Exception:
            used_pdf = False

    if used_pdf and destination.exists():
        try:
            _, pages, pdf_meta = extract_pdf(destination)
            if not pages:
                destination.unlink(missing_ok=True)
                used_pdf = False
        except Exception:
            destination.unlink(missing_ok=True)
            used_pdf = False

    if not pages:
        # Index rich abstract + metadata when full PDF is paywalled or unavailable
        fallback_text = (
            f"Title: {req.title}. Authors: {req.authors}. Year: {req.year or 'N/A'}. "
            f"Venue: {req.venue}. Abstract: {req.abstract or 'Abstract not provided by publisher.'}"
        )
        pages = [{"page": 1, "text": fallback_text}]
        filename = f"{safe_slug}_abstract.txt"

    chunks, meta_sections = build_chunks(pages, paper_id, filename, req.title, workspace_id=ws_id)
    add_chunks(chunks)

    item = {
        "paper_id": paper_id,
        "workspace_id": ws_id,
        "filename": filename,
        "title": req.title,
        "authors": req.authors,
        "year": req.year,
        "venue": req.venue,
        "doi": req.doi,
        "arxiv_id": req.arxiv_id,
        "abstract": req.abstract,
        "pages": len(pages),
        "chunks": len(chunks),
        "sections": meta_sections,
        "source_type": req.source if used_pdf else f"{req.source}-abstract",
        "citation_count": req.citation_count,
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
    }
    db.insert_paper(item)
    await manager.broadcast(
        ws_id,
        "paper.indexed",
        {
            "title": f"Imported from {req.source.upper()}: {req.title}",
            "detail": f"{'Full PDF' if used_pdf else 'Abstract'} · {len(chunks)} chunks",
            "paper": item,
        },
        persist_activity=True,
    )
    return {"message": "Scholarly paper indexed", "full_pdf": used_pdf, **item}


@app.post("/api/scholarly/novelty-check")
async def scholarly_novelty_check(req: NoveltyCheckRequest):
    return await check_gap_novelty(req.gap_title, req.research_question, req.keywords)


# ─── Research Analysis & Real-Time Streaming ───────────────────────────────────
@app.post("/api/research/analyze")
async def analyze(request: AnalyzeRequest):
    ws_id = db.ensure_workspace(request.workspace_id)
    papers = db.list_papers(ws_id)
    if not papers:
        raise HTTPException(400, "Upload or import research papers into this workspace first.")

    t0 = time.perf_counter()
    evidence = hybrid_retrieve(
        request.topic,
        top_k=request.top_k,
        workspace_id=ws_id,
        paper_ids=request.paper_ids,
        focus_mode=request.focus_mode,
    )
    if not evidence:
        raise HTTPException(404, "No matching evidence. Try a broader topic or upload more papers.")

    async def on_stage(info: dict):
        await manager.broadcast(ws_id, "analysis.stage", info)

    analysis = await run_research_pipeline_stream(
        request.topic, evidence, focus_mode=request.focus_mode, on_stage=on_stage
    )
    duration_ms = int((time.perf_counter() - t0) * 1000)
    unique_paper_ids = {e["metadata"]["paper_id"] for e in evidence}
    report = make_report(
        request.topic,
        evidence,
        analysis,
        len(unique_paper_ids) or len(papers),
        workspace_id=ws_id,
        top_k=request.top_k,
        duration_ms=duration_ms,
        focus_mode=request.focus_mode,
    )
    db.save_report_record(report)
    await manager.broadcast(
        ws_id,
        "analysis.complete",
        {
            "title": f"Gap analysis complete: {request.topic[:60]}",
            "detail": f"{len(report.get('candidate_gaps', []))} candidate gaps · {duration_ms} ms",
            "report_id": report["report_id"],
        },
        persist_activity=True,
    )
    return report


@app.post("/api/research/analyze/stream")
async def analyze_stream(request: AnalyzeRequest):
    ws_id = db.ensure_workspace(request.workspace_id)
    papers = db.list_papers(ws_id)
    if not papers:
        raise HTTPException(400, "Upload or import research papers into this workspace first.")

    async def event_generator():
        t0 = time.perf_counter()
        yield f"data: {json.dumps({'type': 'stage', 'stage': 'retrieval', 'title': 'Hybrid Semantic + BM25 Retrieval', 'detail': 'Searching indexed passages with MMR diversity...', 'progress': 12})}\n\n"

        evidence = hybrid_retrieve(
            request.topic,
            top_k=request.top_k,
            workspace_id=ws_id,
            paper_ids=request.paper_ids,
            focus_mode=request.focus_mode,
        )
        if not evidence:
            yield f"data: {json.dumps({'type': 'error', 'detail': 'No matching evidence found.'})}\n\n"
            return

        queue: asyncio.Queue = asyncio.Queue()

        async def on_stage(info: dict):
            await queue.put({"type": "stage", **info})
            await manager.broadcast(ws_id, "analysis.stage", info)

        task = asyncio.create_task(
            run_research_pipeline_stream(request.topic, evidence, focus_mode=request.focus_mode, on_stage=on_stage)
        )

        while not task.done() or not queue.empty():
            try:
                item = await asyncio.wait_for(queue.get(), timeout=0.15)
                yield f"data: {json.dumps(item)}\n\n"
            except asyncio.TimeoutError:
                continue

        analysis = await task
        duration_ms = int((time.perf_counter() - t0) * 1000)
        unique_paper_ids = {e["metadata"]["paper_id"] for e in evidence}
        report = make_report(
            request.topic,
            evidence,
            analysis,
            len(unique_paper_ids) or len(papers),
            workspace_id=ws_id,
            top_k=request.top_k,
            duration_ms=duration_ms,
            focus_mode=request.focus_mode,
        )
        db.save_report_record(report)
        await manager.broadcast(
            ws_id,
            "analysis.complete",
            {
                "title": f"Streamed analysis: {request.topic[:60]}",
                "detail": f"{len(report.get('candidate_gaps', []))} candidate gaps · {duration_ms} ms",
                "report_id": report["report_id"],
            },
            persist_activity=True,
        )
        yield f"data: {json.dumps({'type': 'complete', 'progress': 100, 'report': report})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.get("/api/research/reports")
def list_reports(workspace_id: Optional[str] = None, limit: int = 25):
    return db.list_reports(workspace_id=workspace_id, limit=limit)


@app.get("/api/research/report/{report_id}")
def get_report(report_id: str):
    report = db.get_report_record(report_id)
    if not report:
        raise HTTPException(404, "Report not found.")
    return report


@app.get("/api/research/report/{report_id}/markdown")
def markdown_report(report_id: str):
    report = db.get_report_record(report_id)
    if not report:
        raise HTTPException(404, "Report not found.")
    return PlainTextResponse(
        to_markdown(report),
        headers={"Content-Disposition": f'attachment; filename="research_gap_report_{report_id[:8]}.md"'},
    )


@app.get("/api/research/report/{report_id}/latex")
def latex_report(report_id: str):
    report = db.get_report_record(report_id)
    if not report:
        raise HTTPException(404, "Report not found.")
    return PlainTextResponse(
        to_latex(report),
        headers={"Content-Disposition": f'attachment; filename="research_proposal_{report_id[:8]}.tex"'},
    )


@app.get("/api/research/report/{report_id}/pdf")
def pdf_report(report_id: str):
    report = db.get_report_record(report_id)
    if not report:
        raise HTTPException(404, "Report not found.")
    return Response(
        content=to_pdf_bytes(report),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="research_gap_report_{report_id[:8]}.pdf"'},
    )


@app.get("/api/research/report/{report_id}/docx")
def docx_report(report_id: str):
    report = db.get_report_record(report_id)
    if not report:
        raise HTTPException(404, "Report not found.")
    return Response(
        content=to_docx_bytes(report),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="research_gap_report_{report_id[:8]}.docx"'},
    )


@app.get("/api/research/bibtex")
def export_bibtex(workspace_id: str = "default"):
    papers = db.list_papers(workspace_id)
    return PlainTextResponse(
        to_bibtex(papers),
        headers={"Content-Disposition": f'attachment; filename="corpus_{workspace_id}.bib"'},
    )


# ─── Bookmarked Gaps Pipeline ──────────────────────────────────────────────────
@app.get("/api/bookmarks")
def get_bookmarks(workspace_id: Optional[str] = None):
    return db.list_bookmarks(workspace_id)


@app.post("/api/bookmarks")
async def add_bookmark(req: BookmarkCreateRequest):
    ws_id = db.ensure_workspace(req.workspace_id)
    bm = db.create_bookmark({**req.model_dump(), "workspace_id": ws_id})
    await manager.broadcast(
        ws_id,
        "gap.bookmarked",
        {"title": f"Saved gap: {req.title[:60]}", "bookmark": bm},
        persist_activity=True,
    )
    return bm


@app.patch("/api/bookmarks/{bookmark_id}")
async def patch_bookmark(bookmark_id: str, req: BookmarkUpdateRequest):
    updated = db.update_bookmark(bookmark_id, status=req.status, notes=req.notes)
    if not updated:
        raise HTTPException(404, "Bookmark not found.")
    await manager.broadcast(updated["workspace_id"], "gap.updated", {"bookmark": updated})
    return updated


@app.delete("/api/bookmarks/{bookmark_id}")
async def remove_bookmark(bookmark_id: str):
    ok = db.delete_bookmark(bookmark_id)
    if not ok:
        raise HTTPException(404, "Bookmark not found.")
    return {"message": "Bookmark deleted."}


# ─── RAG Research Copilot Chat ─────────────────────────────────────────────────
@app.get("/api/chat")
def get_chat(workspace_id: str = "default"):
    return db.list_chat_messages(workspace_id)


@app.delete("/api/chat")
def clear_chat(workspace_id: str = "default"):
    db.clear_chat_messages(workspace_id)
    return {"message": "Chat cleared."}


@app.post("/api/chat")
async def post_chat(req: ChatRequest):
    ws_id = db.ensure_workspace(req.workspace_id)
    user_msg = db.add_chat_message(ws_id, "user", req.question, [])
    history = db.list_chat_messages(ws_id, limit=20)
    evidence = hybrid_retrieve(req.question, top_k=req.top_k, workspace_id=ws_id, paper_ids=req.paper_ids)
    reply = await asyncio.to_thread(answer_research_chat, req.question, evidence, history)
    assistant_msg = db.add_chat_message(ws_id, "assistant", reply["answer"], reply["citations"])
    await manager.broadcast(ws_id, "chat.message", {"user": user_msg, "assistant": assistant_msg})
    return {"user_message": user_msg, "assistant_message": assistant_msg, "mode": reply["mode"]}


# ─── Evaluation Lab & Activity Telemetry ───────────────────────────────────────
@app.get("/api/metrics/retrieval")
def retrieval_benchmark(query: str = Query(min_length=3), workspace_id: str = "default", top_k: int = 10):
    return evaluate_retrieval(query=query, workspace_id=workspace_id, top_k=top_k)


@app.get("/api/activity")
def activity_feed(workspace_id: Optional[str] = None, limit: int = 30):
    return db.list_activity_events(workspace_id=workspace_id, limit=limit)


# ─── Real-Time WebSocket Room ──────────────────────────────────────────────────
@app.websocket("/ws/workspace/{workspace_id}")
async def websocket_endpoint(websocket: WebSocket, workspace_id: str = "default"):
    await manager.connect(websocket, workspace_id)
    try:
        await websocket.send_text(
            json.dumps(
                {
                    "event": "connected",
                    "workspace_id": workspace_id,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "payload": {"clients": manager.active_connections()},
                }
            )
        )
        while True:
            raw = await websocket.receive_text()
            if raw == "ping":
                await websocket.send_text(json.dumps({"event": "pong", "timestamp": datetime.now(timezone.utc).isoformat()}))
    except WebSocketDisconnect:
        await manager.disconnect(websocket, workspace_id)
    except Exception:
        await manager.disconnect(websocket, workspace_id)
