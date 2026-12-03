from datetime import datetime, timezone
import re
import uuid
from app import db
from app.services.pdf_processor import build_chunks
from app.services.vector_store import add_chunks

DEMO_PAPERS = [
    {
        "title": "FedRetina-X: Explainable Federated Vision Transformers for Multi-Center Diabetic Retinopathy Screening",
        "authors": "A. Subramanian, L. Chen, M. Alvarez",
        "year": 2025,
        "venue": "IEEE Transactions on Medical Imaging",
        "doi": "10.1109/TMI.2025.3310482",
        "arxiv_id": "2502.04192",
        "citation_count": 42,
        "abstract": "Federated learning enables multi-hospital diabetic retinopathy grading without sharing raw patient fundus scans, yet non-IID scanner shifts and post-hoc explanation unfaithfulness remain unresolved.",
        "pages": [
            {
                "page": 1,
                "text": "Abstract: Federated learning enables collaborative training across ophthalmic clinics without centralizing sensitive fundus images. We introduce FedRetina-X, a hierarchical Vision Transformer trained with FedProx regularization across EyePACS, APTOS-2019, and Messidor-2 cohorts.",
            },
            {
                "page": 3,
                "text": "Methodology: Each hospital client executes local Swin-Tiny blocks with Layer-wise Relevance Propagation (LRP) saliency maps and differential privacy (epsilon=3.2). Global aggregation reweights client gradients via cosine alignment on validation anchors.",
            },
            {
                "page": 7,
                "text": "Limitations and Future Work: However, severe domain shift from low-cost portable fundus cameras causes a 14.3% AUROC drop in rural clinics. Furthermore, gradient-based heatmaps often highlight vessel artifacts rather than microaneurysms, and pediatric cohorts remain severely underrepresented.",
            },
        ],
    },
    {
        "title": "EdgeCrop-ViT: Quantized Lightweight Attention Models for Early Crop Leaf Pathology on Mobile NPUs",
        "authors": "R. K. Patel, S. Okafor, J. Tanaka",
        "year": 2025,
        "venue": "Computers and Electronics in Agriculture",
        "doi": "10.1016/j.compag.2025.108914",
        "arxiv_id": "2501.08811",
        "citation_count": 31,
        "abstract": "On-device plant disease diagnosis demands sub-40ms inference under harsh outdoor lighting, where standard ViTs fail due to memory bottlenecks and PlantVillage lab bias.",
        "pages": [
            {
                "page": 1,
                "text": "Abstract: Early detection of blight and rust in smallholder farms requires offline edge inference. EdgeCrop-ViT combines INT8 post-training quantization with depthwise linear attention achieving 28ms latency on Snapdragon mobile NPUs.",
            },
            {
                "page": 4,
                "text": "Methodology and Experiments: We benchmark MobileNetV3, ConvNeXt-Tiny, and EdgeCrop-ViT on PlantVillage (54,306 lab images) and FieldCrop-12K under varying occlusion and illumination.",
            },
            {
                "page": 8,
                "text": "Limitations and Future Work: However, accuracy drops sharply under co-occurring multi-disease infections and soil background clutter. Lack of calibrated uncertainty prevents the mobile app from abstaining when leaf images are blurry or out-of-distribution.",
            },
        ],
    },
    {
        "title": "CausalMed-RAG: Counterfactual Retrieval-Augmented Reasoning for Clinical Triage Under Missing Modalities",
        "authors": "E. Lindqvist, P. Narayanan, D. Zhou",
        "year": 2026,
        "venue": "Nature Machine Intelligence (Preprint)",
        "doi": "10.1038/s42256-026-00912-x",
        "arxiv_id": "2601.01944",
        "citation_count": 19,
        "abstract": "Clinical LLM triage assistants frequently hallucinate when EHR lab panels are incomplete; counterfactual retrieval grounding reduces unsupported recommendations.",
        "pages": [
            {
                "page": 1,
                "text": "Abstract: Retrieval-Augmented Generation (RAG) improves clinical QA factuality, yet dense retrievers overfit to surface keyword overlap when patient vitals or imaging reports are missing.",
            },
            {
                "page": 5,
                "text": "Methodology: We construct a causal evidence graph over MIMIC-IV notes and PubMed Central guidelines using hybrid BM25 + dense bi-encoder reranking and counterfactual ablation prompts.",
            },
            {
                "page": 9,
                "text": "Limitations and Future Work: A critical bottleneck is high verification latency (3.8s per query) unsuitable for emergency bedside triage, alongside unvalidated generalizability across non-English clinical notes and low-resource district hospitals.",
            },
        ],
    },
    {
        "title": "ProtoGraph-Bio: Mechanistic Concept Bottlenecks for Interpretable Antimicrobial Resistance Prediction",
        "authors": "H. Al-Mansoor, K. Novak, V. Deshmukh",
        "year": 2024,
        "venue": "Bioinformatics / ISMB Proceedings",
        "doi": "10.1093/bioinformatics/btae412",
        "arxiv_id": "2409.12033",
        "citation_count": 64,
        "abstract": "Black-box genomic classifiers achieve high AUROC on antimicrobial resistance yet lack human-auditable biological mechanisms required for wet-lab validation.",
        "pages": [
            {
                "page": 1,
                "text": "Abstract: Predicting pathogen antimicrobial resistance from whole-genome k-mers requires transparent mechanistic biomarkers rather than opaque deep embeddings.",
            },
            {
                "page": 4,
                "text": "Methodology: ProtoGraph-Bio aligns Graph Neural Network subgraphs with curated CARD resistance gene ontologies via Concept Bottleneck Layers across 18,400 bacterial isolates.",
            },
            {
                "page": 8,
                "text": "Limitations and Future Work: However, annotation completeness in CARD lags behind newly emerging plasmid mutations, causing concept leakage and brittle predictions on rare ESKAPE strains without human-in-the-loop expert curation.",
            },
        ],
    },
]


def seed_demo_corpus(workspace_id: str = "default") -> list[dict]:
    ws_id = db.ensure_workspace(workspace_id)
    existing_titles = {p["title"] for p in db.list_papers(ws_id)}
    created = []
    for sample in DEMO_PAPERS:
        if sample["title"] in existing_titles:
            continue
        paper_id = str(uuid.uuid4())
        slug = re.sub(r"[^a-zA-Z0-9]+", "_", sample["title"][:36]).strip("_").lower()
        filename = f"{slug}_demo.pdf"
        chunks, sections = build_chunks(sample["pages"], paper_id, filename, sample["title"], workspace_id=ws_id)
        add_chunks(chunks)
        item = {
            "paper_id": paper_id,
            "workspace_id": ws_id,
            "filename": filename,
            "title": sample["title"],
            "authors": sample["authors"],
            "year": sample["year"],
            "venue": sample["venue"],
            "doi": sample["doi"],
            "arxiv_id": sample["arxiv_id"],
            "abstract": sample["abstract"],
            "pages": len(sample["pages"]),
            "chunks": len(chunks),
            "sections": sections,
            "source_type": "demo-curated",
            "citation_count": sample["citation_count"],
            "uploaded_at": datetime.now(timezone.utc).isoformat(),
        }
        db.insert_paper(item)
        created.append(item)
    return created


def _extract_section_sentence(full_text: str, section_prefix: str, fallback_cues: tuple[str, ...]) -> str:
    # Split on sentence boundaries without breaking decimals like 14.3% or 3.8s
    sentences = [s.strip() for s in re.split(r"(?<!\d)(?<=[.!?])\s+(?=[A-Z])", full_text) if len(s.strip()) > 20]
    for s in sentences:
        if s.lower().startswith(section_prefix.lower()):
            cleaned = re.sub(r"^(?:Methodology(?: and Experiments)?|Limitations and Future Work|Abstract)\s*:\s*", "", s, flags=re.I)
            return cleaned[:220]
    for s in sentences:
        low = s.lower()
        if any(cue in low for cue in fallback_cues):
            cleaned = re.sub(r"^(?:Methodology(?: and Experiments)?|Limitations and Future Work|Abstract)\s*:\s*", "", s, flags=re.I)
            return cleaned[:220]
    return sentences[0][:180] if sentences else "See indexed chunks"


def build_comparison_matrix(workspace_id: str = "default") -> list[dict]:
    papers = db.list_papers(workspace_id)
    rows = []
    with db.get_conn() as conn:
        for p in papers:
            chunk_rows = conn.execute(
                "SELECT text, metadata_json FROM vector_chunks WHERE paper_id = ?",
                (p["paper_id"],),
            ).fetchall()
            full_text = " ".join(r["text"] for r in chunk_rows)
            method_hl = _extract_section_sentence(
                full_text,
                "Methodology",
                ("we introduce", "we propose", "we benchmark", "we construct", "aligns graph", "each hospital client", "quantization"),
            )
            limit_hl = _extract_section_sentence(
                full_text,
                "Limitations",
                ("however,", "a critical bottleneck", "domain shift", "accuracy drops", "unvalidated generalizability", "concept leakage"),
            )
            dataset_hits = re.findall(
                r"\b(EyePACS|APTOS-2019|Messidor-2|PlantVillage|FieldCrop-12K|MIMIC-IV|PubMed Central|CARD|ImageNet|CIFAR)\b",
                full_text,
            )
            rows.append(
                {
                    "paper_id": p["paper_id"],
                    "title": p["title"],
                    "authors": p["authors"],
                    "year": p.get("year"),
                    "venue": p.get("venue") or p.get("source_type", "upload"),
                    "pages": p["pages"],
                    "chunks": p["chunks"],
                    "citation_count": p.get("citation_count", 0),
                    "sections": p.get("sections", {}),
                    "method_highlight": method_hl,
                    "limitation_highlight": limit_hl,
                    "datasets": list(dict.fromkeys(dataset_hits))[:5],
                }
            )
    return rows


def build_corpus_trends(workspace_id: str = "default") -> dict:
    """Aggregates publication year trends, citation velocity, and extracted references."""
    papers = db.list_papers(workspace_id)
    by_year: dict[int, dict] = {}
    venues: dict[str, int] = {}
    extracted_refs: list[dict] = []

    for p in papers:
        yr = p.get("year")
        if isinstance(yr, int) and 1990 <= yr <= 2030:
            bucket = by_year.setdefault(yr, {"year": yr, "papers": 0, "citations": 0})
            bucket["papers"] += 1
            bucket["citations"] += int(p.get("citation_count") or 0)
        venue = (p.get("venue") or p.get("source_type") or "Uploaded PDF").strip()
        venues[venue] = venues.get(venue, 0) + 1
        if p.get("doi") or p.get("arxiv_id"):
            extracted_refs.append(
                {
                    "title": p["title"],
                    "year": yr,
                    "doi": p.get("doi", ""),
                    "arxiv_id": p.get("arxiv_id", ""),
                    "citations": int(p.get("citation_count") or 0),
                }
            )

    timeline = [by_year[k] for k in sorted(by_year)]
    top_venues = [{"venue": v, "count": c} for v, c in sorted(venues.items(), key=lambda x: x[1], reverse=True)[:6]]
    return {
        "total_papers": len(papers),
        "total_citations": sum(int(p.get("citation_count") or 0) for p in papers),
        "timeline": timeline,
        "top_venues": top_venues,
        "references": extracted_refs[:12],
    }
