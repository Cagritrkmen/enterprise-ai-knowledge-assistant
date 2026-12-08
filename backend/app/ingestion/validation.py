"""Upload validation. Everything about an uploaded file is untrusted input."""

import hashlib
import re
import unicodedata
from pathlib import PurePosixPath

from app.ingestion.errors import EmptyFileError, FileTooLargeError, UnsupportedFileTypeError
from app.ingestion.models import DocumentKind

ALLOWED_EXTENSIONS: dict[str, DocumentKind] = {
    ".pdf": "pdf",
    ".txt": "txt",
    ".md": "md",
    ".markdown": "md",
}
MAX_FILENAME_LENGTH = 120


def safe_filename(filename: str) -> str:
    """Reduce a client-supplied name to a harmless display name.

    Removes any directory part (blocks path traversal such as "../../secret")
    and replaces characters outside letters, digits, dot, dash, underscore and space.
    """
    name = PurePosixPath(filename.replace("\\", "/")).name
    name = unicodedata.normalize("NFKC", name)
    name = re.sub(r"[^\w.\- ]", "_", name).strip(" .")
    if len(name) > MAX_FILENAME_LENGTH:
        suffix = PurePosixPath(name).suffix
        name = name[: MAX_FILENAME_LENGTH - len(suffix)] + suffix
    return name or "document"


def validate_upload(filename: str, data: bytes, max_bytes: int) -> tuple[str, DocumentKind]:
    """Check type and size. Returns the cleaned filename and the document kind."""
    name = safe_filename(filename)
    kind = ALLOWED_EXTENSIONS.get(PurePosixPath(name).suffix.lower())
    if kind is None:
        raise UnsupportedFileTypeError("Only PDF, TXT and Markdown files are supported.")
    if len(data) == 0:
        raise EmptyFileError("The file is empty.")
    if len(data) > max_bytes:
        limit_mb = max_bytes / (1024 * 1024)
        raise FileTooLargeError(f"The file is larger than the {limit_mb:.0f} MB limit.")
    # The extension is only a claim; a real PDF starts with these bytes.
    if kind == "pdf" and not data.lstrip().startswith(b"%PDF-"):
        raise UnsupportedFileTypeError("The file has a .pdf extension but is not a PDF.")
    return name, kind


def compute_document_id(data: bytes) -> str:
    """Content hash: the same bytes always give the same ID, so re-uploads do not duplicate."""
    return hashlib.sha256(data).hexdigest()[:16]
