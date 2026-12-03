import math
import re
import time
import numpy as np
from app.services.vector_store import search

STOP = {
    "the", "and", "for", "with", "that", "this", "from", "into", "are", "was",
    "were", "have", "has", "using", "based", "their", "our", "can", "how",
    "what", "when", "where", "which", "study", "paper", "also", "such", "more",
    "than", "been", "these", "those", "between", "through", "approach", "results",
    "abstract", "introduction", "methodology", "methods", "experiments", "evaluation",
    "limitations", "limitation", "future", "work", "discussion", "conclusion", "however",
    "across", "under", "without", "remain", "remains", "critical", "often", "several",
    "various", "require", "requires", "while", "when", "each", "both", "many", "most",
    "some", "other", "high", "low", "only", "used", "show", "shows", "due", "over",
}


def tokens(text: str) -> list[str]:
    return [w for w in re.findall(r"[a-zA-Z0-9-]{3,}", text.lower()) if w not in STOP]


def _focus_boost(section: str, focus_mode: str) -> float:
    s = (section or "").lower()
    if focus_mode == "limitations" and ("limitation" in s or "discussion" in s or "conclusion" in s):
        return 0.14
    if focus_mode == "methodology" and ("method" in s or "experiment" in s):
        return 0.14
    if focus_mode == "datasets" and ("experiment" in s or "method" in s or "result" in s):
        return 0.12
    return 0.04 if "limitation" in s else 0.0


def _mmr_select(candidates: list[dict], top_k: int, lambda_param: float = 0.78) -> list[dict]:
    """Maximal Marginal Relevance to diversify passages across papers and sections."""
    if len(candidates) <= top_k:
        for c in candidates:
            c.pop("_embedding", None)
        return candidates

    selected: list[dict] = []
    remaining = list(candidates)
    paper_seen: dict[str, int] = {}

    while remaining and len(selected) < top_k:
        best_idx = 0
        best_mmr = -1e9
        for i, cand in enumerate(remaining):
            rel = cand["score"]
            pid = cand["metadata"].get("paper_id", "")
            # Slight diversity penalty if same paper already dominates
            paper_penalty = 0.05 * paper_seen.get(pid, 0)
            sim_to_sel = 0.0
            emb_c = cand.get("_embedding")
            if selected and emb_c is not None:
                sims = []
                for sel in selected:
                    emb_s = sel.get("_embedding")
                    if emb_s is not None:
                        sims.append(float(np.dot(emb_c, emb_s)))
                if sims:
                    sim_to_sel = max(sims)
            mmr = lambda_param * rel - (1.0 - lambda_param) * sim_to_sel - paper_penalty
            if mmr > best_mmr:
                best_mmr = mmr
                best_idx = i
        chosen = remaining.pop(best_idx)
        pid = chosen["metadata"].get("paper_id", "")
        paper_seen[pid] = paper_seen.get(pid, 0) + 1
        selected.append(chosen)

    for c in selected:
        c.pop("_embedding", None)
    return selected


def hybrid_retrieve(
    query: str,
    top_k: int = 14,
    workspace_id: str | None = "default",
    paper_ids: list[str] | None = None,
    focus_mode: str = "balanced",
) -> list[dict]:
    rows = search(query, limit=max(top_k * 4, 30), workspace_id=workspace_id, paper_ids=paper_ids)
    if not rows:
        return []

    query_terms = tokens(query)
    q_set = set(query_terms)

    # Lightweight IDF across candidate pool
    df: dict[str, int] = {}
    doc_tokens_list = []
    for row in rows:
        dt = tokens(row["text"])
        doc_tokens_list.append(dt)
        for term in set(dt):
            df[term] = df.get(term, 0) + 1

    n_docs = len(rows)
    avg_len = max(sum(len(d) for d in doc_tokens_list) / max(n_docs, 1), 1.0)

    for row, dt in zip(rows, doc_tokens_list):
        if not q_set:
            bm25_norm = 0.0
        else:
            tf_map: dict[str, int] = {}
            for t in dt:
                tf_map[t] = tf_map.get(t, 0) + 1
            bm25 = 0.0
            k1, b = 1.5, 0.75
            dl = len(dt)
            for qt in q_set:
                f = tf_map.get(qt, 0)
                if f > 0:
                    idf = math.log(1.0 + (n_docs - df.get(qt, 0) + 0.5) / (df.get(qt, 0) + 0.5))
                    bm25 += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * dl / avg_len)))
            bm25_norm = min(1.0, bm25 / max(len(q_set) * 1.6, 1.0))

        overlap = len(q_set & set(dt)) / max(len(q_set), 1)
        kw_score = 0.65 * bm25_norm + 0.35 * overlap
        section = row["metadata"].get("section", "Body")
        boost = _focus_boost(section, focus_mode)

        row["keyword_score"] = round(float(kw_score), 4)
        row["semantic_score"] = round(float(row["semantic_score"]), 4)
        row["score"] = round(float(0.66 * row["semantic_score"] + 0.34 * kw_score + boost), 4)

    rows.sort(key=lambda x: x["score"], reverse=True)
    return _mmr_select(rows, top_k=top_k)


def evaluate_retrieval(query: str, workspace_id: str = "default", top_k: int = 10) -> dict:
    """Computes live Semantic-only vs Hybrid+MMR retrieval benchmarks."""
    t0 = time.perf_counter()
    sem_rows = search(query, limit=top_k, workspace_id=workspace_id)
    sem_ms = (time.perf_counter() - t0) * 1000.0
    for r in sem_rows:
        r.pop("_embedding", None)

    t1 = time.perf_counter()
    hyb_rows = hybrid_retrieve(query, top_k=top_k, workspace_id=workspace_id)
    hyb_ms = (time.perf_counter() - t1) * 1000.0

    sem_papers = {r["metadata"].get("paper_id") for r in sem_rows}
    hyb_papers = {r["metadata"].get("paper_id") for r in hyb_rows}
    sem_avg = round(sum(r["semantic_score"] for r in sem_rows) / max(len(sem_rows), 1), 4)
    hyb_avg = round(sum(r["score"] for r in hyb_rows) / max(len(hyb_rows), 1), 4)

    return {
        "query": query,
        "top_k": top_k,
        "semantic_only": {
            "avg_score": sem_avg,
            "unique_papers": len(sem_papers),
            "latency_ms": round(sem_ms, 2),
            "results": [
                {
                    "paper_title": r["metadata"].get("paper_title"),
                    "page": r["metadata"].get("page"),
                    "section": r["metadata"].get("section", "Body"),
                    "score": round(r["semantic_score"], 4),
                    "snippet": r["text"][:180],
                }
                for r in sem_rows[:5]
            ],
        },
        "hybrid_mmr": {
            "avg_score": hyb_avg,
            "unique_papers": len(hyb_papers),
            "latency_ms": round(hyb_ms, 2),
            "results": [
                {
                    "paper_title": r["metadata"].get("paper_title"),
                    "page": r["metadata"].get("page"),
                    "section": r["metadata"].get("section", "Body"),
                    "semantic_score": r["semantic_score"],
                    "keyword_score": r["keyword_score"],
                    "score": r["score"],
                    "snippet": r["text"][:180],
                }
                for r in hyb_rows[:5]
            ],
        },
    }
