import io
import fitz
from fastapi.testclient import TestClient
from app.main import app


def _make_sample_pdf_bytes(text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    data = doc.tobytes()
    doc.close()
    return data


def test_health_and_workspaces():
    client = TestClient(app)
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert "embedding_backend" in body

    ws_res = client.get("/api/workspaces")
    assert ws_res.status_code == 200
    assert any(w["id"] == "default" for w in ws_res.json())


def test_full_rag_pipeline_upload_analyze_chat_bookmark_export():
    client = TestClient(app)

    # Create isolated test workspace
    ws = client.post(
        "/api/workspaces",
        json={"name": "Pytest Lab", "domain": "Medical AI", "description": "Automated test lab", "color": "#10b981"},
    )
    assert ws.status_code == 200
    ws_id = ws.json()["id"]

    try:
        pdf_text = (
            "Abstract: Explainable federated learning for early retinal disease screening across clinics. "
            "Methodology: We train a lightweight Vision Transformer using FedProx across three hospital datasets. "
            "Limitations and Future Work: However, non-IID domain shift and scarce labeled pediatric samples remain major bottlenecks."
        )
        pdf_bytes = _make_sample_pdf_bytes(pdf_text)

        up = client.post(
            "/api/papers/upload",
            data={"workspace_id": ws_id},
            files={"file": ("retinal_fedprox.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
        )
        assert up.status_code == 200
        paper = up.json()
        assert paper["chunks"] >= 1

        # Analyze
        an = client.post(
            "/api/research/analyze",
            json={"topic": "federated learning retinal disease domain shift", "top_k": 5, "workspace_id": ws_id},
        )
        assert an.status_code == 200
        report = an.json()
        assert len(report["candidate_gaps"]) >= 1
        assert len(report["knowledge_graph"]["nodes"]) >= 2
        report_id = report["report_id"]

        # Exports (Markdown, LaTeX, BibTeX, PDF, DOCX)
        md = client.get(f"/api/research/report/{report_id}/markdown")
        assert md.status_code == 200 and "# Research Gap Analysis:" in md.text

        tex = client.get(f"/api/research/report/{report_id}/latex")
        assert tex.status_code == 200 and r"\documentclass" in tex.text

        bib = client.get(f"/api/research/bibtex?workspace_id={ws_id}")
        assert bib.status_code == 200 and "@article{" in bib.text

        pdf_exp = client.get(f"/api/research/report/{report_id}/pdf")
        assert pdf_exp.status_code == 200 and pdf_exp.content.startswith(b"%PDF")

        docx_exp = client.get(f"/api/research/report/{report_id}/docx")
        assert docx_exp.status_code == 200 and docx_exp.content.startswith(b"PK")

        # Bookmark gap
        first_gap = report["candidate_gaps"][0]
        bm = client.post(
            "/api/bookmarks",
            json={
                "workspace_id": ws_id,
                "report_id": report_id,
                "gap_index": 0,
                "title": first_gap["title"],
                "description": first_gap["description"],
                "research_question": first_gap["possible_research_question"],
                "confidence": first_gap["confidence"],
                "novelty_score": first_gap["novelty_score"],
                "feasibility_score": first_gap["feasibility_score"],
                "impact_score": first_gap["impact_score"],
            },
        )
        assert bm.status_code == 200
        bm_id = bm.json()["id"]

        upd = client.patch(f"/api/bookmarks/{bm_id}", json={"status": "validated", "notes": "Confirmed via test"})
        assert upd.status_code == 200 and upd.json()["status"] == "validated"

        # Copilot Chat
        chat = client.post(
            "/api/chat",
            json={"workspace_id": ws_id, "question": "What are the main limitations in retinal federated learning?"},
        )
        assert chat.status_code == 200
        assert len(chat.json()["assistant_message"]["citations"]) >= 1

        # Retrieval Evaluation Benchmark
        ev = client.get(f"/api/metrics/retrieval?query=federated+learning+limitations&workspace_id={ws_id}&top_k=5")
        assert ev.status_code == 200
        assert "hybrid_mmr" in ev.json() and "semantic_only" in ev.json()

        # Demo seed & comparison matrix
        seed = client.post(f"/api/corpus/demo-seed?workspace_id={ws_id}")
        assert seed.status_code == 200 and seed.json()["seeded_count"] == 4
        comp = client.get(f"/api/corpus/comparison?workspace_id={ws_id}")
        assert comp.status_code == 200 and len(comp.json()) >= 4
        trends = client.get(f"/api/corpus/trends?workspace_id={ws_id}")
        assert trends.status_code == 200 and trends.json()["total_papers"] >= 4

        # Cleanup paper
        rm = client.delete(f"/api/papers/{paper['paper_id']}")
        assert rm.status_code == 200
    finally:
        client.delete(f"/api/workspaces/{ws_id}")
