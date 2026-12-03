import os
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")


class Settings:
    gemini_api_key: str | None = os.getenv("GEMINI_API_KEY") or None
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
    openai_api_key: str | None = os.getenv("OPENAI_API_KEY") or None
    openai_model: str = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    embedding_model: str = os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
    db_path: Path = ROOT / os.getenv("DB_PATH", "./data/gapfinder.db")
    chroma_path: Path = ROOT / os.getenv("CHROMA_PATH", "./data/chroma")
    upload_dir: Path = ROOT / os.getenv("UPLOAD_DIR", "./data/uploads")
    report_dir: Path = ROOT / os.getenv("REPORT_DIR", "./data/reports")
    web_dist_dir: Path = ROOT / "web" / "dist"
    max_upload_mb: int = int(os.getenv("MAX_UPLOAD_MB", "50"))
    chunk_size: int = int(os.getenv("CHUNK_SIZE", "900"))
    chunk_overlap: int = int(os.getenv("CHUNK_OVERLAP", "160"))
    cors_origins: str = os.getenv("CORS_ORIGINS", "*")


settings = Settings()
for folder in (settings.chroma_path, settings.upload_dir, settings.report_dir, settings.db_path.parent):
    folder.mkdir(parents=True, exist_ok=True)
