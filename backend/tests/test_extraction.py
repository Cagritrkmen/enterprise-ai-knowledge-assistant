import pytest

from app.ingestion.errors import EmptyFileError, ScannedPdfError, TextExtractionError
from app.ingestion.extraction import extract_pages, normalize_text
from tests.pdf_factory import make_pdf


def test_normalize_text_collapses_layout_whitespace() -> None:
    raw = "Title\r\n\r\n\r\n\r\nSome   text\twith  gaps \n next line\x00"

    assert normalize_text(raw) == "Title\n\nSome text with gaps\nnext line"


def test_plain_text_is_a_single_page() -> None:
    pages = extract_pages("txt", "Leave policy: 14 days.".encode())

    assert [(p.page, p.text) for p in pages] == [(1, "Leave policy: 14 days.")]


def test_markdown_with_bom_and_turkish_characters() -> None:
    pages = extract_pages("md", "﻿# İzin Politikası\nYıllık izin 14 gündür.".encode("utf-8"))

    assert pages[0].text == "# İzin Politikası\nYıllık izin 14 gündür."


def test_text_that_is_not_utf8_is_rejected() -> None:
    with pytest.raises(TextExtractionError):
        extract_pages("txt", "İzin".encode("utf-16"))


def test_whitespace_only_text_is_rejected() -> None:
    with pytest.raises(EmptyFileError):
        extract_pages("txt", b"  \n\t  ")


def test_pdf_pages_keep_their_page_numbers() -> None:
    pdf = make_pdf(
        [
            "Annual leave is 14 days for new employees.",
            "Up to five unused days can be carried over.",
        ]
    )

    pages = extract_pages("pdf", pdf)

    assert [p.page for p in pages] == [1, 2]
    assert "14 days" in pages[0].text
    assert "carried over" in pages[1].text


def test_pdf_without_text_layer_is_rejected_as_scanned() -> None:
    with pytest.raises(ScannedPdfError, match="Scanned PDFs are not supported"):
        extract_pages("pdf", make_pdf(["", "", ""]))


def test_corrupted_pdf_gives_a_clear_error() -> None:
    with pytest.raises(TextExtractionError, match="could not be read"):
        extract_pages("pdf", b"%PDF-1.4 this is not really a pdf")
