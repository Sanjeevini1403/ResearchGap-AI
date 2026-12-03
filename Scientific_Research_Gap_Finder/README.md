# GapPulse AI — Scientific Research Gap Finder (Web + Mobile + Real-Time RAG)

An enterprise-grade, real-time **Literature Intelligence & Research Gap Discovery Platform** powered by FastAPI, WebSockets/SSE, Hybrid Semantic + BM25 + MMR Retrieval, Live arXiv/OpenAlex Search, React + TypeScript Web App, and Expo React Native Mobile App.

> Candidate gaps are evidence-led hypotheses grounded in your indexed corpus. Always validate novelty using the built-in Live Novelty Cross-Check and expert peer review.

---

## Architecture & Key Capabilities

### 1. Real-Time Backend (`app/`)
- **Persistent SQLite + Vector Store (`app/db.py`, `app/services/vector_store.py`)**: Multi-workspace support, paper metadata & section parsing, report history, gap Kanban bookmarks, RAG chat memory, and live activity audit log.
- **Real-Time WebSockets & SSE (`app/services/realtime.py`, `/ws/workspace/{id}`, `/api/research/analyze/stream`)**: Live 6-stage multi-agent progress streaming and instant Web ↔ Mobile synchronization.
- **Hybrid Retrieval + MMR Diversity (`app/services/retrieval.py`)**: Combines dense semantic similarity, BM25 term weighting, section-focus boosting, and Maximal Marginal Relevance across papers.
- **Live Scholarly Discovery & Novelty Cross-Check (`app/services/scholarly.py`)**: Search **arXiv** and **OpenAlex** live, 1-click download & index PDFs, and check whether recent papers (2023+) already address any candidate gap.
- **Knowledge Graph & Quantitative Gap Scoring (`app/services/graph_builder.py`)**: Maps relationships across Topic → Papers → Themes → Methodologies → Candidate Gaps, with Novelty / Feasibility / Impact scores.
- **Grounded RAG Research Copilot (`POST /api/chat`)**: Conversational Q&A with inline `[ID]` paper/page citations.
- **Multi-Format Exports**: Download reports as **PDF (`.pdf`)**, **Word (`.docx`)**, **Markdown (`.md`)**, **LaTeX Proposal (`.tex`)**, or **BibTeX (`.bib`)**.
- **Research Trend & Reference Analytics (`GET /api/corpus/trends`)**: Publication timeline, citation density, and auto-extracted DOI/arXiv identifiers.
- **Docker & CI/CD Ready**: Multi-stage `Dockerfile`, `docker-compose.yml`, and GitHub Actions workflow (`.github/workflows/ci.yml`).

### 2. Web Application (`web/`)
- Built with **React 18 + TypeScript + Vite + Tailwind CSS v4** (and pre-bundled into `web/dist/` so FastAPI serves it directly on port `8000`).
- Features **Discovery Studio**, **Corpus & Live arXiv/OpenAlex Search**, **Interactive SVG Knowledge Graph**, **2D Gap Priority Matrix**, **AI Research Copilot**, **Saved Gaps Kanban**, **Retrieval Evaluation Lab**, **Dark/Light Theme**, and **Pair Mobile App QR Modal**.

### 3. Mobile Companion App (`mobile/`)
- Built with **Expo React Native + TypeScript**.
- Features **Real-Time WebSocket Sync**, **PDF Upload via Document Picker**, **Live arXiv/OpenAlex Search & Import**, **Gap Discovery & Novelty Check**, **RAG Copilot Chat**, **Saved Gaps Tracker**, and **LAN Server Connect**.

---

## Quick Start

### 1. Start Backend + Web App
```bash
# Optional: configure GEMINI_API_KEY or OPENAI_API_KEY in .env
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
Open `http://127.0.0.1:8000` in your browser!

*(For frontend hot-reload development, run `npm run dev` inside `web/` on port `5173`.)*

### 2. Start Mobile App (`mobile/`)
```bash
cd mobile
npx expo start
```
In the Web App, click **"Pair Mobile App"** to get your local Wi-Fi URL (e.g. `http://192.168.x.x:8000`) and enter it in the Mobile App's **Connect** tab.

### 3. Run Tests
```bash
python -m pytest -v
cd web && npm run build
cd mobile && npm run typecheck
```
