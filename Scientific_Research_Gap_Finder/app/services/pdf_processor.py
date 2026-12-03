import re
from collections import Counter
from pathlib import Path
import fitz
from app.config import settings

_SECTION_PATTERNS = [
    ("Limitations & Future Work", re.compile(r"\b(limitations?|future work|threats to validity|open challenges?|weaknesses)\b", re.I)),
    ("Methodology", re.compile(r"\b(methodology|methods?|proposed (framework|approach|architecture|model)|algorithm|experimental setup|implementation)\b", re.I)),
    ("Experiments & Results", re.compile(r"\b(experiments?|evaluation|results?|ablation|benchmarks?|performance)\b", re.I)),
    ("Related Work", re.compile(r"\b(related work|literature review|background|prior art)\b", re.I)),
    ("Discussion", re.compile(r"\b(discussion|implications|interpretation)\b", re.I)),
    ("Conclusion", re.compile(r"\b(conclusions?|summary|concluding remarks)\b", re.I)),
    ("Abstract", re.compile(r"\babstract\b", re.I)),
    ("Introduction", re.compile(r"\bintroduction\b", re.I)),
]


def clean_text(text: str) -> str:
    text = text.replace("\x00", " ")
    text = re.sub(r"-\s*\n\s*", "", text)
    return re.sub(r"\s+", " ", text).strip()


def detect_section(text: str, page_num: int) -> str:
    head = text[:280]
    for name, pattern in _SECTION_PATTERNS:
        if pattern.search(head):
            return name
    if page_num == 1:
        return "Abstract / Intro"
    for name, pattern in _SECTION_PATTERNS:
        if pattern.search(text[:700]):
            return name
    return "Body"


def extract_metadata_heuristics(pages: list[dict], doc_meta: dict, fallback_stem: str) -> dict:
    first_page = pages[0]["text"] if pages else ""
    full_sample = " ".join(p["text"] for p in pages[:2])

    title = (doc_meta or {}).get("title") or ""
    if not title or title.lower().startswith("untitled") or len(title.strip()) < 5:
        lines = [ln.strip() for ln in first_page.split(". ") if len(ln.strip()) > 12]
        title = lines[0][:160] if lines else fallback_stem.replace("_", " ")

    authors = (doc_meta or {}).get("author") or "Unknown Authors"

    doi_match = re.search(r"\b(10\.\d{4,9}/[-._;()/:A-Za-z0-9]+)\b", full_sample)
    doi = doi_match.group(1).rstrip(".") if doi_match else ""

    arxiv_match = re.search(r"arXiv:\s*(\d{4}\.\d{4,5}(?:v\d+)?)", full_sample, re.I)
    arxiv_id = arxiv_match.group(1) if arxiv_match else ""

    year_matches = re.findall(r"\b(20[0-2][0-9]|199[0-9])\b", full_sample)
    year = int(year_matches[0]) if year_matches else None

    abstract = ""
    abs_match = re.search(r"abstract[:\s\-]+(.{80,1200}?)(?:\b1\s+introduction\b|\bintroduction\b|\bkeywords\b)", first_page, re.I)
    if abs_match:
        abstract = abs_match.group(1).strip()
    elif first_page:
        abstract = first_page[:500].strip()

    return {
        "title": title.strip(),
        "authors": authors.strip() if authors else "Unknown Authors",
        "doi": doi,
        "arxiv_id": arxiv_id,
        "year": year,
        "abstract": abstract,
    }


def chunk_text(text: str, size: int | None = None, overlap: int | None = None) -> list[str]:
    size = size or settings.chunk_size
    overlap = overlap or settings.chunk_overlap
    if overlap >= size:
        raise ValueError("Chunk overlap must be smaller than chunk size")
    words, chunks, start = text.split(), [], 0
    while start < len(words):
        end = min(start + size, len(words))
        chunk = " ".join(words[start:end]).strip()
        if chunk:
            chunks.append(chunk)
        if end == len(words):
            break
        start = end - overlap
    return chunks


def _ocr_pages_if_needed(doc) -> list[dict]:
    """Optional OCR fallback for scanned image-only PDFs using EasyOCR when available."""
    try:
        import easyocr
        import numpy as np

        reader = easyocr.Reader(["en"], gpu=False, verbose=False)
        ocr_pages = []
        for index, page in enumerate(doc):
            if index >= 10:  # cap OCR pages to keep response predictable
                break
            pix = page.get_pixmap(dpi=150)
            img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
            lines = reader.readtext(img, detail=0, paragraph=True)
            txt = clean_text(" ".join(lines))
            if txt:
                ocr_pages.append({"page": index + 1, "text": txt})
        return ocr_pages
    except Exception:
        return []


def extract_pdf(path: Path):
    doc = fitz.open(path)
    pages = []
    for index, page in enumerate(doc):
        text = clean_text(page.get_text("text"))
        if text:
            pages.append({"page": index + 1, "text": text})
    if not pages:
        pages = _ocr_pages_if_needed(doc)
    meta = extract_metadata_heuristics(pages, doc.metadata or {}, path.stem)
    doc.close()
    return meta["title"], pages, meta


def build_chunks(
    pages: list[dict],
    paper_id: str,
    filename: str,
    title: str,
    workspace_id: str = "default",
) -> tuple[list[dict], dict[str, int]]:
    rows = []
    section_counts: Counter[str] = Counter()
    for page in pages:
        for n, chunk in enumerate(chunk_text(page["text"])):
            section = detect_section(chunk, int(page["page"]))
            section_counts[section] += 1
            rows.append(
                {
                    "id": f"{paper_id}_p{page['page']}_c{n}",
                    "text": chunk,
                    "metadata": {
                        "paper_id": paper_id,
                        "workspace_id": workspace_id,
                        "filename": filename,
                        "paper_title": title,
                        "page": int(page["page"]),
                        "chunk": n,
                        "section": section,
                    },
                }
            )
    return rows, dict(section_counts)
