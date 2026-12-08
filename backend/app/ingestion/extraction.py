"""Text extraction: turn file bytes into page-numbered plain text."""

import re
from io import BytesIO

from pypdf import PdfReader

from app.ingestion.errors import EmptyFileError, ScannedPdfError, TextExtractionError
from app.ingestion.models import DocumentKind, PageText

# Below this average, a PDF is assumed to be scanned images without a text layer.
MIN_AVERAGE_CHARS_PER_PAGE = 20


def normalize_text(text: str) -> str:
    """Tidy whitespace so chunk sizes reflect real content, not layout artefacts."""
    text = text.replace("\x00", "").replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r" ?\n ?", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_pages(kind: DocumentKind, data: bytes) -> list[PageText]:
    """Return the text of each page. Page numbers start at 1."""
    if kind == "pdf":
        return _extract_pdf(data)
    return _extract_plain_text(data)


def _extract_plain_text(data: bytes) -> list[PageText]:
    try:
        # "utf-8-sig" also removes the byte-order mark that some Windows editors add.
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError as error:
        raise TextExtractionError("The file is not valid UTF-8 text.") from error
    text = normalize_text(text)
    if not text:
        raise EmptyFileError("The file contains no text.")
    return [PageText(page=1, text=text)]


def _extract_pdf(data: bytes) -> list[PageText]:
    try:
        reader = PdfReader(BytesIO(data))
        if reader.is_encrypted:
            raise TextExtractionError("Password-protected PDFs are not supported.")
        pages = [
            PageText(page=number, text=normalize_text(page.extract_text() or ""))
            for number, page in enumerate(reader.pages, start=1)
        ]
    except TextExtractionError:
        raise
    except Exception as error:
        # pypdf raises many different exception types on malformed files. This is the
        # boundary to an untrusted file format, so all of them become one clear error.
        raise TextExtractionError("The PDF could not be read. It may be corrupted.") from error

    if not pages:
        raise EmptyFileError("The PDF has no pages.")
    total_chars = sum(len(page.text) for page in pages)
    if total_chars < MIN_AVERAGE_CHARS_PER_PAGE * len(pages):
        raise ScannedPdfError(
            "No extractable text was found. Scanned PDFs are not supported (OCR is not available)."
        )
    return pages
