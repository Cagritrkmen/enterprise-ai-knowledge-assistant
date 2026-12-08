import pytest

from app.ingestion.errors import EmptyFileError, FileTooLargeError, UnsupportedFileTypeError
from app.ingestion.validation import compute_document_id, safe_filename, validate_upload

MAX_BYTES = 1024


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("report.pdf", "report.pdf"),
        ("../../etc/passwd.txt", "passwd.txt"),
        ("C:\\Users\\someone\\notes.md", "notes.md"),
        ("çalışma kuralları.pdf", "çalışma kuralları.pdf"),
        ("bad<name>|file?.txt", "bad_name__file_.txt"),
        ("...", "document"),
    ],
)
def test_safe_filename(raw: str, expected: str) -> None:
    assert safe_filename(raw) == expected


def test_safe_filename_truncates_but_keeps_extension() -> None:
    name = safe_filename("a" * 300 + ".pdf")

    assert len(name) == 120
    assert name.endswith(".pdf")


@pytest.mark.parametrize(
    ("filename", "data", "kind"),
    [
        ("a.txt", b"hello", "txt"),
        ("a.MD", b"# hi", "md"),
        ("notes.markdown", b"# hi", "md"),
        ("a.pdf", b"%PDF-1.4 ...", "pdf"),
    ],
)
def test_validate_upload_accepts_supported_types(filename: str, data: bytes, kind: str) -> None:
    assert validate_upload(filename, data, MAX_BYTES) == (filename, kind)


@pytest.mark.parametrize("filename", ["malware.exe", "archive.zip", "noextension", "page.html"])
def test_validate_upload_rejects_unsupported_types(filename: str) -> None:
    with pytest.raises(UnsupportedFileTypeError):
        validate_upload(filename, b"data", MAX_BYTES)


def test_validate_upload_rejects_empty_file() -> None:
    with pytest.raises(EmptyFileError):
        validate_upload("a.txt", b"", MAX_BYTES)


def test_validate_upload_enforces_size_limit() -> None:
    validate_upload("a.txt", b"x" * MAX_BYTES, MAX_BYTES)
    with pytest.raises(FileTooLargeError):
        validate_upload("a.txt", b"x" * (MAX_BYTES + 1), MAX_BYTES)


def test_validate_upload_rejects_fake_pdf() -> None:
    with pytest.raises(UnsupportedFileTypeError):
        validate_upload("renamed.pdf", b"MZ this is really an executable", MAX_BYTES)


def test_document_id_depends_only_on_content() -> None:
    assert compute_document_id(b"same") == compute_document_id(b"same")
    assert compute_document_id(b"same") != compute_document_id(b"different")
    assert len(compute_document_id(b"same")) == 16
