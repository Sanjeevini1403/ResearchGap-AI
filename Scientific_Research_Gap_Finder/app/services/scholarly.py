import re
import xml.etree.ElementTree as ET
from pathlib import Path
import httpx

_ATOM_NS = {"atom": "http://www.w3.org/2005/Atom", "arxiv": "http://arxiv.org/schemas/atom"}


async def search_arxiv(query: str, limit: int = 8) -> list[dict]:
    url = "https://export.arxiv.org/api/query"
    params = {
        "search_query": f"all:{query}",
        "start": 0,
        "max_results": limit,
        "sortBy": "relevance",
        "sortOrder": "descending",
    }
    try:
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
        root = ET.fromstring(resp.text)
    except Exception:
        return []

    results = []
    for entry in root.findall("atom:entry", _ATOM_NS):
        raw_id = entry.findtext("atom:id", default="", namespaces=_ATOM_NS)
        arxiv_id = raw_id.rsplit("/abs/", 1)[-1] if "/abs/" in raw_id else raw_id.rsplit("/", 1)[-1]
        title = re.sub(r"\s+", " ", entry.findtext("atom:title", default="", namespaces=_ATOM_NS)).strip()
        summary = re.sub(r"\s+", " ", entry.findtext("atom:summary", default="", namespaces=_ATOM_NS)).strip()
        published = entry.findtext("atom:published", default="", namespaces=_ATOM_NS)
        year = int(published[:4]) if published[:4].isdigit() else None
        authors = [
            a.findtext("atom:name", default="", namespaces=_ATOM_NS).strip()
            for a in entry.findall("atom:author", _ATOM_NS)
        ]
        pdf_url = ""
        for link in entry.findall("atom:link", _ATOM_NS):
            if link.attrib.get("title") == "pdf" or link.attrib.get("type") == "application/pdf":
                pdf_url = link.attrib.get("href", "")
                break
        if not pdf_url and arxiv_id:
            pdf_url = f"https://arxiv.org/pdf/{arxiv_id}.pdf"

        results.append(
            {
                "id": f"arxiv:{arxiv_id}",
                "source": "arxiv",
                "title": title,
                "authors": ", ".join(authors[:5]) + (" et al." if len(authors) > 5 else ""),
                "year": year,
                "venue": "arXiv Preprint",
                "doi": "",
                "arxiv_id": arxiv_id,
                "abstract": summary,
                "pdf_url": pdf_url,
                "url": raw_id,
                "citation_count": 0,
            }
        )
    return results


def _reconstruct_abstract(inv_idx: dict | None) -> str:
    if not inv_idx or not isinstance(inv_idx, dict):
        return ""
    words: dict[int, str] = {}
    for word, positions in inv_idx.items():
        for pos in positions:
            words[pos] = word
    return " ".join(words[k] for k in sorted(words))[:1800]


async def search_openalex(query: str, limit: int = 8) -> list[dict]:
    url = "https://api.openalex.org/works"
    params = {
        "search": query,
        "per-page": limit,
        "sort": "relevance_score:desc",
    }
    headers = {"User-Agent": "ScientificResearchGapFinder/2.0 (mailto:research@gapfinder.local)"}
    try:
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
            resp = await client.get(url, params=params, headers=headers)
            resp.raise_for_status()
        data = resp.json()
    except Exception:
        return []

    results = []
    for w in data.get("results", []):
        title = (w.get("title") or "").strip()
        if not title:
            continue
        authorships = w.get("authorships") or []
        author_names = [a.get("author", {}).get("display_name", "") for a in authorships if a.get("author")]
        oa = w.get("open_access") or {}
        primary_loc = w.get("primary_location") or {}
        pdf_url = oa.get("oa_url") or primary_loc.get("pdf_url") or ""
        source_info = primary_loc.get("source") or {}
        venue = source_info.get("display_name") or "Scholarly Journal / Venue"
        doi = (w.get("doi") or "").replace("https://doi.org/", "")
        abstract = _reconstruct_abstract(w.get("abstract_inverted_index"))
        results.append(
            {
                "id": w.get("id") or title[:40],
                "source": "openalex",
                "title": title,
                "authors": ", ".join(author_names[:5]) + (" et al." if len(author_names) > 5 else ""),
                "year": w.get("publication_year"),
                "venue": venue,
                "doi": doi,
                "arxiv_id": "",
                "abstract": abstract,
                "pdf_url": pdf_url,
                "url": w.get("doi") or w.get("id") or "",
                "citation_count": int(w.get("cited_by_count") or 0),
            }
        )
    return results


async def search_scholarly(query: str, source: str = "all", limit: int = 10) -> dict:
    if source == "arxiv":
        items = await search_arxiv(query, limit=limit)
        return {"query": query, "source": source, "count": len(items), "results": items}
    if source == "openalex":
        items = await search_openalex(query, limit=limit)
        return {"query": query, "source": source, "count": len(items), "results": items}

    half = max(3, limit // 2 + 1)
    arxiv_items = await search_arxiv(query, limit=half)
    oa_items = await search_openalex(query, limit=half)

    seen_titles = set()
    merged = []
    for item in arxiv_items + oa_items:
        norm = re.sub(r"[^a-z0-9]", "", item["title"].lower())[:60]
        if norm and norm not in seen_titles:
            seen_titles.add(norm)
            merged.append(item)
    return {"query": query, "source": "all", "count": len(merged[:limit]), "results": merged[:limit]}


async def download_pdf(pdf_url: str, destination: Path) -> bool:
    headers = {"User-Agent": "Mozilla/5.0 ScientificResearchGapFinder/2.0"}
    async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
        resp = await client.get(pdf_url, headers=headers)
        resp.raise_for_status()
        content = resp.content
        if not content.startswith(b"%PDF") and "pdf" not in resp.headers.get("content-type", "").lower():
            return False
        destination.write_bytes(content)
        return True


async def check_gap_novelty(gap_title: str, research_question: str = "", keywords: list[str] | None = None) -> dict:
    """Queries live OpenAlex + arXiv to gauge whether a candidate gap already has recent publications."""
    terms = " ".join(keywords[:5]) if keywords else ""
    query = f"{gap_title} {terms}".strip() or research_question[:120]
    arxiv_hits = await search_arxiv(query, limit=5)
    oa_hits = await search_openalex(query, limit=5)

    combined = []
    seen = set()
    for hit in arxiv_hits + oa_hits:
        key = re.sub(r"[^a-z0-9]", "", hit["title"].lower())[:50]
        if key not in seen:
            seen.add(key)
            combined.append(hit)

    recent_hits = [h for h in combined if (h.get("year") or 0) >= 2023]
    total_found = len(combined)
    recent_count = len(recent_hits)

    if total_found == 0:
        saturation = "High Opportunity (Sparse External Hits)"
        novelty_verdict = "High"
    elif recent_count <= 2:
        saturation = "Emerging Frontier (Few Recent Works)"
        novelty_verdict = "Medium-High"
    else:
        saturation = "Active Area (Validate Differentiation)"
        novelty_verdict = "Moderate"

    return {
        "query_used": query,
        "saturation_status": saturation,
        "novelty_verdict": novelty_verdict,
        "recent_matches_count": recent_count,
        "total_matches_checked": total_found,
        "related_publications": combined[:6],
    }
