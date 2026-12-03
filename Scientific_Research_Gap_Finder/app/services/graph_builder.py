def build_knowledge_graph(topic: str, evidence: list[dict], analysis: dict) -> dict:
    """Constructs a multi-layered Research Knowledge Graph (Topic, Papers, Themes, Methods, Gaps)."""
    nodes: list[dict] = []
    edges: list[dict] = []
    seen_ids: set[str] = set()

    def add_node(nid: str, label: str, ntype: str, score: float = 0.7, meta: dict | None = None):
        if nid in seen_ids:
            return
        seen_ids.add(nid)
        nodes.append(
            {
                "id": nid,
                "label": label[:48] + ("…" if len(label) > 48 else ""),
                "full_label": label,
                "type": ntype,
                "weight": round(score, 3),
                "meta": meta or {},
            }
        )

    root_id = "topic_root"
    add_node(root_id, topic, "topic", 1.0)

    ev_by_id = {}
    for i, e in enumerate(evidence):
        ev_id = i + 1
        meta = e.get("metadata", {})
        pid = meta.get("paper_id", f"p{ev_id}")
        ev_by_id[ev_id] = pid
        p_node_id = f"paper_{pid}"
        add_node(
            p_node_id,
            meta.get("paper_title", "Untitled Paper"),
            "paper",
            float(e.get("score", 0.7)),
            {"page": meta.get("page"), "section": meta.get("section", "Body")},
        )
        edges.append({"source": root_id, "target": p_node_id, "relation": "retrieved_for", "weight": float(e.get("score", 0.6))})

    for idx, theme in enumerate((analysis.get("themes") or [])[:8]):
        t_id = f"theme_{idx}"
        add_node(t_id, str(theme), "theme", 0.75)
        edges.append({"source": root_id, "target": t_id, "relation": "recurring_theme", "weight": 0.7})

    for idx, method in enumerate((analysis.get("methodologies") or [])[:5]):
        m_id = f"method_{idx}"
        add_node(m_id, str(method), "method", 0.68)
        edges.append({"source": root_id, "target": m_id, "relation": "uses_method", "weight": 0.65})

    for idx, gap in enumerate((analysis.get("candidate_gaps") or [])[:6]):
        g_id = f"gap_{idx}"
        conf = str(gap.get("confidence", "Medium"))
        w = 0.95 if conf == "High" else (0.8 if conf == "Medium" else 0.65)
        add_node(
            g_id,
            gap.get("title", f"Candidate Gap {idx+1}"),
            "gap",
            w,
            {
                "confidence": conf,
                "novelty_score": gap.get("novelty_score", 75),
                "feasibility_score": gap.get("feasibility_score", 72),
                "impact_score": gap.get("impact_score", 80),
            },
        )
        edges.append({"source": root_id, "target": g_id, "relation": "proposes_gap", "weight": w})
        for eid in gap.get("evidence_ids") or []:
            pid = ev_by_id.get(eid)
            if pid:
                edges.append({"source": f"paper_{pid}", "target": g_id, "relation": "evidences", "weight": 0.85})

    return {"nodes": nodes, "edges": edges}
