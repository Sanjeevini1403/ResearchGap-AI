from app.services.pdf_processor import chunk_text

def test_chunk_overlap():
    words = [f"word{i}" for i in range(30)]
    chunks = chunk_text(" ".join(words), size=10, overlap=2)
    assert len(chunks) == 4
    assert "word8" in chunks[0] and "word8" in chunks[1]
    assert "word29" in chunks[-1]

def test_empty():
    assert chunk_text("") == []
