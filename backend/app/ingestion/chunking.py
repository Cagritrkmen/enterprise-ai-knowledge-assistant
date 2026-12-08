"""Chunking: split page text into overlapping pieces that end at natural boundaries."""

import re
import uuid

from app.ingestion.models import Chunk, PageText

# Fixed namespace so that chunk IDs are reproducible across runs and machines.
CHUNK_NAMESPACE = uuid.UUID("6f1b6c1e-6d43-4d0b-9b0a-3a7f6f2c9e11")

# A sentence ending or a blank line. A single newline is not a boundary, because many
# documents are hard-wrapped and a line can end in the middle of a sentence.
_SENTENCE_END = re.compile(r"[.!?][\"')\]]?\s|\n\n")
_WHITESPACE = re.compile(r"\s")


def split_text(text: str, chunk_size: int, overlap: int) -> list[str]:
    """Split text into pieces of at most `chunk_size` characters.

    Each piece starts `overlap` characters before the previous one ended, so a sentence
    cut at a boundary is still complete in one of the two neighbouring pieces.
    """
    if chunk_size <= 0:
        raise ValueError("chunk_size must be positive")
    if not 0 <= overlap <= chunk_size // 2:
        raise ValueError("overlap must be between 0 and half of chunk_size")

    text = text.strip()
    pieces: list[str] = []
    start = 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        if end < len(text):
            end = _find_break(text, start, end)
        piece = text[start:end].strip()
        if piece:
            pieces.append(piece)
        if end >= len(text):
            break
        # Step back by the overlap, but always move forward to guarantee termination.
        start = max(_word_start(text, end - overlap, end), start + 1)
    return pieces


def _find_break(text: str, start: int, end: int) -> int:
    """Pick where a chunk should end: after a sentence if possible, else at a space."""
    # Only look in the second half, so chunks do not become very short.
    search_from = start + (end - start) // 2
    window = text[search_from:end]

    sentence_ends = list(_SENTENCE_END.finditer(window))
    if sentence_ends:
        return search_from + sentence_ends[-1].end()
    spaces = list(_WHITESPACE.finditer(window))
    if spaces:
        return search_from + spaces[-1].end()
    return end  # One very long word: cut it at the size limit.


def _word_start(text: str, position: int, limit: int) -> int:
    """Move `position` forward to the start of a word so chunks do not begin mid-word."""
    if position <= 0 or text[position - 1].isspace():
        return position
    match = _WHITESPACE.search(text, position, limit)
    return match.end() if match else position


def chunk_pages(
    document_id: str, pages: list[PageText], chunk_size: int, overlap: int
) -> list[Chunk]:
    """Chunk each page separately, so every chunk maps to exactly one page number."""
    chunks: list[Chunk] = []
    for page in pages:
        for text in split_text(page.text, chunk_size, overlap):
            index = len(chunks)
            chunks.append(
                Chunk(
                    # uuid5 is deterministic: same document and index give the same ID.
                    chunk_id=str(uuid.uuid5(CHUNK_NAMESPACE, f"{document_id}:{index}")),
                    document_id=document_id,
                    index=index,
                    page=page.page,
                    text=text,
                )
            )
    return chunks
