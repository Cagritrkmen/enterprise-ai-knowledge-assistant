"""Chunking: pack whole sentences into overlapping pieces of limited size."""

import re
import uuid

from app.ingestion.models import Chunk, PageText

# Fixed namespace so that chunk IDs are reproducible across runs and machines.
CHUNK_NAMESPACE = uuid.UUID("6f1b6c1e-6d43-4d0b-9b0a-3a7f6f2c9e11")

# A sentence ending or a blank line. A single newline is not a boundary, because many
# documents are hard-wrapped and a line can end in the middle of a sentence.
_SENTENCE_END = re.compile(r"[.!?][\"')\]]?\s+|\n\n+")
_WHITESPACE = re.compile(r"\s+")


def split_text(text: str, chunk_size: int, overlap: int) -> list[str]:
    """Split text into pieces of at most `chunk_size` characters made of whole sentences.

    A new piece repeats the last sentences of the previous one, up to `overlap` characters,
    so neighbouring pieces share context. Pieces start and end at sentence boundaries;
    only a single sentence longer than `chunk_size` is cut.
    """
    if chunk_size <= 0:
        raise ValueError("chunk_size must be positive")
    if not 0 <= overlap <= chunk_size // 2:
        raise ValueError("overlap must be between 0 and half of chunk_size")

    pieces: list[str] = []
    current: list[str] = []  # sentences of the piece being built
    for sentence in _split_sentences(text.strip(), chunk_size):
        if current and len("".join(current) + sentence.rstrip()) > chunk_size:
            pieces.append("".join(current).strip())
            current = _overlap_tail(current, overlap)
            # Drop the repeated sentences if they leave no room for the new one.
            if len("".join(current) + sentence.rstrip()) > chunk_size:
                current = []
        current.append(sentence)
    if current:
        pieces.append("".join(current).strip())
    return [piece for piece in pieces if piece]


def _split_sentences(text: str, max_length: int) -> list[str]:
    """Cut text after each sentence end. Every unit keeps its trailing whitespace,
    so joining the units gives back the original text."""
    units: list[str] = []
    position = 0
    for match in _SENTENCE_END.finditer(text):
        units.append(text[position : match.end()])
        position = match.end()
    if position < len(text):
        units.append(text[position:])

    result: list[str] = []
    for unit in units:
        result.extend(_split_long_unit(unit, max_length))
    return result


def _split_long_unit(unit: str, max_length: int) -> list[str]:
    """Break one over-long sentence at spaces, or mid-word if it has none."""
    parts: list[str] = []
    while len(unit.rstrip()) > max_length:
        spaces = list(_WHITESPACE.finditer(unit, max_length // 2, max_length + 1))
        cut = spaces[-1].end() if spaces else max_length
        parts.append(unit[:cut])
        unit = unit[cut:]
    if unit:
        parts.append(unit)
    return parts


def _overlap_tail(sentences: list[str], overlap: int) -> list[str]:
    """The last whole sentences of a piece that fit into `overlap` characters."""
    tail: list[str] = []
    length = 0
    for sentence in reversed(sentences):
        if length + len(sentence) > overlap:
            break
        tail.insert(0, sentence)
        length += len(sentence)
    return tail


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
