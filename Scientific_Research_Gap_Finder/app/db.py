import json
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from app.config import settings

_LOCK = threading.RLock()


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def get_conn():
    with _LOCK:
        conn = sqlite3.connect(str(settings.db_path), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS workspaces (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                domain TEXT NOT NULL DEFAULT 'Interdisciplinary Science',
                description TEXT NOT NULL DEFAULT '',
                color TEXT NOT NULL DEFAULT '#10b981',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS papers (
                paper_id TEXT PRIMARY KEY,
                workspace_id TEXT NOT NULL DEFAULT 'default',
                filename TEXT NOT NULL,
                title TEXT NOT NULL,
                authors TEXT NOT NULL DEFAULT 'Unknown Authors',
                year INTEGER,
                venue TEXT NOT NULL DEFAULT '',
                doi TEXT NOT NULL DEFAULT '',
                arxiv_id TEXT NOT NULL DEFAULT '',
                abstract TEXT NOT NULL DEFAULT '',
                pages INTEGER NOT NULL DEFAULT 0,
                chunks INTEGER NOT NULL DEFAULT 0,
                sections_json TEXT NOT NULL DEFAULT '{}',
                source_type TEXT NOT NULL DEFAULT 'upload',
                citation_count INTEGER NOT NULL DEFAULT 0,
                uploaded_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS vector_chunks (
                chunk_id TEXT PRIMARY KEY,
                paper_id TEXT NOT NULL,
                workspace_id TEXT NOT NULL DEFAULT 'default',
                text TEXT NOT NULL,
                metadata_json TEXT NOT NULL,
                embedding BLOB NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_vc_paper ON vector_chunks(paper_id);
            CREATE INDEX IF NOT EXISTS idx_vc_ws ON vector_chunks(workspace_id);

            CREATE TABLE IF NOT EXISTS reports (
                report_id TEXT PRIMARY KEY,
                workspace_id TEXT NOT NULL DEFAULT 'default',
                topic TEXT NOT NULL,
                top_k INTEGER NOT NULL DEFAULT 14,
                papers_analyzed INTEGER NOT NULL DEFAULT 0,
                mode TEXT NOT NULL DEFAULT 'local-hybrid',
                duration_ms INTEGER NOT NULL DEFAULT 0,
                report_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS gap_bookmarks (
                id TEXT PRIMARY KEY,
                workspace_id TEXT NOT NULL DEFAULT 'default',
                report_id TEXT NOT NULL,
                gap_index INTEGER NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                research_question TEXT NOT NULL DEFAULT '',
                confidence TEXT NOT NULL DEFAULT 'Medium',
                novelty_score INTEGER NOT NULL DEFAULT 70,
                feasibility_score INTEGER NOT NULL DEFAULT 70,
                impact_score INTEGER NOT NULL DEFAULT 75,
                status TEXT NOT NULL DEFAULT 'candidate',
                notes TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS chat_messages (
                id TEXT PRIMARY KEY,
                workspace_id TEXT NOT NULL DEFAULT 'default',
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                citations_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS activity_events (
                id TEXT PRIMARY KEY,
                workspace_id TEXT NOT NULL DEFAULT 'default',
                event_type TEXT NOT NULL,
                title TEXT NOT NULL,
                detail TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );
            """
        )
        existing = conn.execute("SELECT id FROM workspaces WHERE id = 'default'").fetchone()
        if not existing:
            conn.execute(
                "INSERT INTO workspaces (id, name, domain, description, color, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (
                    "default",
                    "Primary Research Lab",
                    "AI & Computational Science",
                    "Default evidence-led research discovery workspace.",
                    "#10b981",
                    _utc_now(),
                ),
            )


def _migrate_legacy_papers_json() -> None:
    legacy_path = settings.report_dir / "papers.json"
    if not legacy_path.exists():
        return
    try:
        items = json.loads(legacy_path.read_text(encoding="utf-8"))
    except Exception:
        return
    if not isinstance(items, list) or not items:
        return
    with get_conn() as conn:
        for item in items:
            pid = item.get("paper_id")
            if not pid:
                continue
            row = conn.execute("SELECT paper_id FROM papers WHERE paper_id = ?", (pid,)).fetchone()
            if not row:
                conn.execute(
                    """INSERT INTO papers (paper_id, workspace_id, filename, title, pages, chunks, uploaded_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (
                        pid,
                        item.get("workspace_id", "default"),
                        item.get("filename", "paper.pdf"),
                        item.get("title", "Untitled Paper"),
                        int(item.get("pages", 1)),
                        int(item.get("chunks", 0)),
                        item.get("uploaded_at", _utc_now()),
                    ),
                )


init_db()
_migrate_legacy_papers_json()


def list_workspaces() -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT w.*,
                   (SELECT COUNT(*) FROM papers p WHERE p.workspace_id = w.id) AS paper_count,
                   (SELECT COUNT(*) FROM reports r WHERE r.workspace_id = w.id) AS report_count,
                   (SELECT COUNT(*) FROM gap_bookmarks g WHERE g.workspace_id = w.id) AS bookmark_count
            FROM workspaces w
            ORDER BY CASE WHEN w.id = 'default' THEN 0 ELSE 1 END, w.created_at DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]


def create_workspace(name: str, domain: str, description: str, color: str) -> dict:
    ws_id = str(uuid.uuid4())[:12]
    now = _utc_now()
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO workspaces (id, name, domain, description, color, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (ws_id, name, domain, description, color, now),
        )
    return {
        "id": ws_id,
        "name": name,
        "domain": domain,
        "description": description,
        "color": color,
        "created_at": now,
        "paper_count": 0,
        "report_count": 0,
        "bookmark_count": 0,
    }


def delete_workspace(ws_id: str) -> bool:
    if ws_id == "default":
        return False
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM workspaces WHERE id = ?", (ws_id,))
        conn.execute("DELETE FROM vector_chunks WHERE workspace_id = ?", (ws_id,))
        conn.execute("DELETE FROM papers WHERE workspace_id = ?", (ws_id,))
        conn.execute("DELETE FROM reports WHERE workspace_id = ?", (ws_id,))
        conn.execute("DELETE FROM gap_bookmarks WHERE workspace_id = ?", (ws_id,))
        conn.execute("DELETE FROM chat_messages WHERE workspace_id = ?", (ws_id,))
        conn.execute("DELETE FROM activity_events WHERE workspace_id = ?", (ws_id,))
        return cur.rowcount > 0


def ensure_workspace(ws_id: str) -> str:
    with get_conn() as conn:
        row = conn.execute("SELECT id FROM workspaces WHERE id = ?", (ws_id,)).fetchone()
        return ws_id if row else "default"


def list_papers(workspace_id: str | None = None) -> list[dict]:
    with get_conn() as conn:
        if workspace_id:
            rows = conn.execute(
                "SELECT * FROM papers WHERE workspace_id = ? ORDER BY uploaded_at DESC",
                (workspace_id,),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM papers ORDER BY uploaded_at DESC").fetchall()
        result = []
        for r in rows:
            d = dict(r)
            try:
                d["sections"] = json.loads(d.pop("sections_json", "{}") or "{}")
            except Exception:
                d["sections"] = {}
            result.append(d)
        return result


def get_paper(paper_id: str) -> dict | None:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM papers WHERE paper_id = ?", (paper_id,)).fetchone()
        if not row:
            return None
        d = dict(row)
        try:
            d["sections"] = json.loads(d.pop("sections_json", "{}") or "{}")
        except Exception:
            d["sections"] = {}
        return d


def insert_paper(item: dict) -> dict:
    with get_conn() as conn:
        conn.execute(
            """INSERT OR REPLACE INTO papers (
                paper_id, workspace_id, filename, title, authors, year, venue, doi,
                arxiv_id, abstract, pages, chunks, sections_json, source_type, citation_count, uploaded_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                item["paper_id"],
                item.get("workspace_id", "default"),
                item["filename"],
                item["title"],
                item.get("authors", "Unknown Authors"),
                item.get("year"),
                item.get("venue", ""),
                item.get("doi", ""),
                item.get("arxiv_id", ""),
                item.get("abstract", ""),
                int(item.get("pages", 0)),
                int(item.get("chunks", 0)),
                json.dumps(item.get("sections", {})),
                item.get("source_type", "upload"),
                int(item.get("citation_count", 0)),
                item.get("uploaded_at", _utc_now()),
            ),
        )
    return item


def delete_paper_record(paper_id: str) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM papers WHERE paper_id = ?", (paper_id,))
        return cur.rowcount > 0


def save_report_record(report: dict) -> None:
    with get_conn() as conn:
        conn.execute(
            """INSERT OR REPLACE INTO reports (
                report_id, workspace_id, topic, top_k, papers_analyzed, mode, duration_ms, report_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                report["report_id"],
                report.get("workspace_id", "default"),
                report["topic"],
                int(report.get("top_k", 14)),
                int(report.get("papers_analyzed", 0)),
                report.get("mode", "local-hybrid"),
                int(report.get("duration_ms", 0)),
                json.dumps(report),
                report["created_at"],
            ),
        )
    (settings.report_dir / f"{report['report_id']}.json").write_text(
        json.dumps(report, indent=2), encoding="utf-8"
    )


def get_report_record(report_id: str) -> dict | None:
    with get_conn() as conn:
        row = conn.execute("SELECT report_json FROM reports WHERE report_id = ?", (report_id,)).fetchone()
        if row:
            return json.loads(row["report_json"])
    path = settings.report_dir / f"{report_id}.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return None


def list_reports(workspace_id: str | None = None, limit: int = 25) -> list[dict]:
    with get_conn() as conn:
        if workspace_id:
            rows = conn.execute(
                """SELECT report_id, workspace_id, topic, top_k, papers_analyzed, mode, duration_ms, created_at, report_json
                   FROM reports WHERE workspace_id = ? ORDER BY created_at DESC LIMIT ?""",
                (workspace_id, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                """SELECT report_id, workspace_id, topic, top_k, papers_analyzed, mode, duration_ms, created_at, report_json
                   FROM reports ORDER BY created_at DESC LIMIT ?""",
                (limit,),
            ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            try:
                parsed = json.loads(d.pop("report_json"))
                d["gap_count"] = len(parsed.get("candidate_gaps", []))
                d["evidence_count"] = len(parsed.get("evidence", []))
            except Exception:
                d["gap_count"] = 0
                d["evidence_count"] = 0
            out.append(d)
        return out


def list_bookmarks(workspace_id: str | None = None) -> list[dict]:
    with get_conn() as conn:
        if workspace_id:
            rows = conn.execute(
                "SELECT * FROM gap_bookmarks WHERE workspace_id = ? ORDER BY updated_at DESC",
                (workspace_id,),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM gap_bookmarks ORDER BY updated_at DESC").fetchall()
        return [dict(r) for r in rows]


def create_bookmark(data: dict) -> dict:
    bm_id = str(uuid.uuid4())[:12]
    now = _utc_now()
    with get_conn() as conn:
        conn.execute(
            """INSERT INTO gap_bookmarks (
                id, workspace_id, report_id, gap_index, title, description, research_question,
                confidence, novelty_score, feasibility_score, impact_score, status, notes, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                bm_id,
                data.get("workspace_id", "default"),
                data["report_id"],
                int(data["gap_index"]),
                data["title"],
                data.get("description", ""),
                data.get("research_question", ""),
                data.get("confidence", "Medium"),
                int(data.get("novelty_score", 70)),
                int(data.get("feasibility_score", 70)),
                int(data.get("impact_score", 75)),
                data.get("status", "candidate"),
                data.get("notes", ""),
                now,
            ),
        )
    return {"id": bm_id, **data, "updated_at": now}


def update_bookmark(bm_id: str, status: str | None = None, notes: str | None = None) -> dict | None:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM gap_bookmarks WHERE id = ?", (bm_id,)).fetchone()
        if not row:
            return None
        new_status = status if status is not None else row["status"]
        new_notes = notes if notes is not None else row["notes"]
        now = _utc_now()
        conn.execute(
            "UPDATE gap_bookmarks SET status = ?, notes = ?, updated_at = ? WHERE id = ?",
            (new_status, new_notes, now, bm_id),
        )
        updated = dict(row)
        updated["status"] = new_status
        updated["notes"] = new_notes
        updated["updated_at"] = now
        return updated


def delete_bookmark(bm_id: str) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM gap_bookmarks WHERE id = ?", (bm_id,))
        return cur.rowcount > 0


def list_chat_messages(workspace_id: str, limit: int = 50) -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM chat_messages WHERE workspace_id = ? ORDER BY created_at ASC LIMIT ?",
            (workspace_id, limit),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            try:
                d["citations"] = json.loads(d.pop("citations_json", "[]") or "[]")
            except Exception:
                d["citations"] = []
            out.append(d)
        return out


def add_chat_message(workspace_id: str, role: str, content: str, citations: list | None = None) -> dict:
    msg_id = str(uuid.uuid4())[:12]
    now = _utc_now()
    cits = citations or []
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO chat_messages (id, workspace_id, role, content, citations_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (msg_id, workspace_id, role, content, json.dumps(cits), now),
        )
    return {"id": msg_id, "workspace_id": workspace_id, "role": role, "content": content, "citations": cits, "created_at": now}


def clear_chat_messages(workspace_id: str) -> None:
    with get_conn() as conn:
        conn.execute("DELETE FROM chat_messages WHERE workspace_id = ?", (workspace_id,))


def add_activity_event(workspace_id: str, event_type: str, title: str, detail: str = "") -> dict:
    ev_id = str(uuid.uuid4())[:12]
    now = _utc_now()
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO activity_events (id, workspace_id, event_type, title, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (ev_id, workspace_id, event_type, title, detail, now),
        )
    return {"id": ev_id, "workspace_id": workspace_id, "event_type": event_type, "title": title, "detail": detail, "created_at": now}


def list_activity_events(workspace_id: str | None = None, limit: int = 30) -> list[dict]:
    with get_conn() as conn:
        if workspace_id:
            rows = conn.execute(
                "SELECT * FROM activity_events WHERE workspace_id = ? ORDER BY created_at DESC LIMIT ?",
                (workspace_id, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM activity_events ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [dict(r) for r in rows]
