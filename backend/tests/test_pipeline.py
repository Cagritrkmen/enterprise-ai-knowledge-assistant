from pathlib import Path

import pytest
from pydantic import ValidationError

from app.config import Settings
from app.ingestion.errors import IngestionError
from app.ingestion.pipeline import prepare_document
from tests.pdf_factory import make_pdf

SAMPLE_DOCS = Path(__file__).resolve().parents[2] / "sample_docs"


def settings(**overrides: int) -> Settings:
    return Settings(_env_file=None, environment="test", **overrides)


def test_prepare_pdf_document() -> None:
    pdf = make_pdf(["Annual leave is 14 days for new employees.", "Sick leave needs a certificate."])

    document = prepare_document("../uploads/handbook.pdf", pdf, settings())

    assert document.filename == "handbook.pdf"
    assert document.kind == "pdf"
    assert document.page_count == 2
    assert [chunk.page for chunk in document.chunks] == [1, 2]


def test_same_content_gives_same_ids() -> None:
    data = b"Remote work requires the VPN."

    first = prepare_document("a.txt", data, settings())
    second = prepare_document("renamed.txt", data, settings())

    assert first.document_id == second.document_id
    assert first.chunks[0].chunk_id == second.chunks[0].chunk_id


@pytest.mark.parametrize("name", ["employee-handbook.md", "security-policy.md", "remote-work-guidelines.txt"])
def test_sample_documents_are_chunked_within_limits(name: str) -> None:
    config = settings()

    document = prepare_document(name, (SAMPLE_DOCS / name).read_bytes(), config)

    assert len(document.chunks) >= 2
    assert all(0 < len(chunk.text) <= config.chunk_size for chunk in document.chunks)


def test_pipeline_errors_share_one_base_class() -> None:
    with pytest.raises(IngestionError):
        prepare_document("notes.docx", b"data", settings())


def test_settings_reject_overlap_larger_than_half_the_chunk() -> None:
    with pytest.raises(ValidationError):
        settings(chunk_size=100, chunk_overlap=60)
