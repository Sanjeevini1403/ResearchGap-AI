import hashlib
import re
from functools import lru_cache
import numpy as np
from app.config import settings

_DIM = 384
_MODEL_FAILED = False
_MODEL_LOADED = False


@lru_cache(maxsize=1)
def _load_st_model():
    global _MODEL_FAILED, _MODEL_LOADED
    if _MODEL_FAILED:
        return None
    try:
        from sentence_transformers import SentenceTransformer

        m = SentenceTransformer(settings.embedding_model, local_files_only=True)
        _MODEL_LOADED = True
        return m
    except Exception:
        try:
            from sentence_transformers import SentenceTransformer

            m = SentenceTransformer(settings.embedding_model)
            _MODEL_LOADED = True
            return m
        except Exception:
            _MODEL_FAILED = True
            return None


def _hash_embed(text: str) -> list[float]:
    """Deterministic 384-d signed feature hashing embedding (words + char 4-grams)."""
    vec = np.zeros(_DIM, dtype=np.float32)
    tokens = re.findall(r"[a-zA-Z0-9-]{2,}", (text or "").lower())
    if not tokens:
        return vec.tolist()
    for tok in tokens:
        h = int(hashlib.blake2b(tok.encode("utf-8"), digest_size=8).hexdigest(), 16)
        idx = h % _DIM
        sign = 1.0 if ((h >> 16) & 1) == 0 else -1.0
        vec[idx] += sign * (1.2 if len(tok) > 5 else 0.8)
        if len(tok) >= 4:
            for i in range(len(tok) - 3):
                ng = tok[i : i + 4]
                gh = int(hashlib.blake2b(ng.encode("utf-8"), digest_size=4).hexdigest(), 16)
                vec[gh % _DIM] += 0.35 if ((gh >> 8) & 1) == 0 else -0.35
    norm = float(np.linalg.norm(vec))
    if norm > 0:
        vec /= norm
    return vec.tolist()


def embedding_backend() -> str:
    """Non-blocking status check for /api/health (never blocks on model download)."""
    if _MODEL_LOADED:
        return "sentence-transformers"
    if _MODEL_FAILED:
        return "local-hash-projection"
    return "sentence-transformers (ready)"


def embed_texts(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    m = _load_st_model()
    if m is not None:
        return m.encode(texts, normalize_embeddings=True, show_progress_bar=False).tolist()
    return [_hash_embed(t) for t in texts]


def embed_query(query: str) -> list[float]:
    m = _load_st_model()
    if m is not None:
        return m.encode([query], normalize_embeddings=True, show_progress_bar=False)[0].tolist()
    return _hash_embed(query)
