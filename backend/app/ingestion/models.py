"""Data structures passed between ingestion steps."""

from dataclasses import dataclass
from typing import Literal

DocumentKind = Literal["pdf", "txt", "md"]


@dataclass(frozen=True)
class PageText:
    """Text of one page. TXT and MD files are treated as a single page 1."""

    page: int
    text: str


@dataclass(frozen=True)
class Chunk:
    """A piece of a document that will be embedded and stored as one vector."""

    chunk_id: str
    document_id: str
    index: int
    page: int
    text: str


@dataclass(frozen=True)
class PreparedDocument:
    """Result of validation, extraction and chunking; ready to be embedded."""

    document_id: str
    filename: str
    kind: DocumentKind
    page_count: int
    chunks: list[Chunk]
