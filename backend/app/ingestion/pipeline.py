"""Runs the ingestion steps in order. Embedding and storage are added in Milestone 2b."""

from app.config import Settings
from app.ingestion.chunking import chunk_pages
from app.ingestion.extraction import extract_pages
from app.ingestion.models import PreparedDocument
from app.ingestion.validation import compute_document_id, validate_upload


def prepare_document(filename: str, data: bytes, settings: Settings) -> PreparedDocument:
    """Validate, extract and chunk one file. Raises IngestionError with a user-safe message."""
    name, kind = validate_upload(filename, data, settings.max_upload_bytes)
    pages = extract_pages(kind, data)
    document_id = compute_document_id(data)
    chunks = chunk_pages(document_id, pages, settings.chunk_size, settings.chunk_overlap)
    return PreparedDocument(
        document_id=document_id,
        filename=name,
        kind=kind,
        page_count=len(pages),
        chunks=chunks,
    )
