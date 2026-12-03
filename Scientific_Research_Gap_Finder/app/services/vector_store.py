import json
import numpy as np
from app.db import get_conn
from app.services.embeddings import embed_query, embed_texts


def add_chunks(chunks: list[dict]) -> None:
    if not chunks:
        return
    vectors = embed_texts([c["text"] for c in chunks])
    with get_conn() as conn:
        for chunk, vec in zip(chunks, vectors):
            meta = chunk["metadata"]
            arr = np.asarray(vec, dtype=np.float32).tobytes()
            conn.execute(
                """INSERT OR REPLACE INTO vector_chunks
                   (chunk_id, paper_id, workspace_id, text, metadata_json, embedding)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (
                    chunk["id"],
                    meta["paper_id"],
                    meta.get("workspace_id", "default"),
                    chunk["text"],
                    json.dumps(meta),
                    arr,
                ),
            )


def search(
    query: str,
    limit: int = 12,
    workspace_id: str | None = "default",
    paper_ids: list[str] | None = None,
) -> list[dict]:
    with get_conn() as conn:
        sql = "SELECT chunk_id, text, metadata_json, embedding FROM vector_chunks WHERE 1=1"
        params: list = []
        if workspace_id:
            sql += " AND workspace_id = ?"
            params.append(workspace_id)
        if paper_ids:
            placeholders = ",".join("?" for _ in paper_ids)
            sql += f" AND paper_id IN ({placeholders})"
            params.extend(paper_ids)
        rows = conn.execute(sql, params).fetchall()

    if not rows:
        return []

    q_vec = np.asarray(embed_query(query), dtype=np.float32)
    q_norm = float(np.linalg.norm(q_vec))
    if q_norm > 0:
        q_vec = q_vec / q_norm

    scored: list[dict] = []
    for row in rows:
        emb = np.frombuffer(row["embedding"], dtype=np.float32)
        if emb.shape[0] != q_vec.shape[0]:
            continue
        e_norm = float(np.linalg.norm(emb))
        sim = float(np.dot(emb, q_vec) / (e_norm + 1e-9)) if e_norm > 0 else 0.0
        scored.append(
            {
                "chunk_id": row["chunk_id"],
                "text": row["text"],
                "metadata": json.loads(row["metadata_json"]),
                "semantic_score": max(0.0, min(1.0, (sim + 1.0) / 2.0 if sim < 0 else sim)),
                "_embedding": emb,
            }
        )

    scored.sort(key=lambda x: x["semantic_score"], reverse=True)
    return scored[:limit]


def delete_paper(paper_id: str) -> None:
    with get_conn() as conn:
        conn.execute("DELETE FROM vector_chunks WHERE paper_id = ?", (paper_id,))


def count_chunks(workspace_id: str | None = None) -> int:
    with get_conn() as conn:
        if workspace_id:
            row = conn.execute(
                "SELECT COUNT(*) AS c FROM vector_chunks WHERE workspace_id = ?", (workspace_id,)
            ).fetchone()
        else:
            row = conn.execute("SELECT COUNT(*) AS c FROM vector_chunks").fetchone()
        return int(row["c"]) if row else 0
