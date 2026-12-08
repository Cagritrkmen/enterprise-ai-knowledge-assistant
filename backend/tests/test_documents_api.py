from pathlib import Path

from fastapi.testclient import TestClient
from qdrant_client import QdrantClient

from app.dependencies import get_vector_store
from app.vector_store import VectorStore
from tests.conftest import ClientFactory
from tests.pdf_factory import make_pdf

SAMPLE_DOCS = Path(__file__).resolve().parents[2] / "sample_docs"
LEAVE_TEXT = b"Annual leave is 14 days for new employees."
VPN_TEXT = b"Remote employees must connect through the VPN."


def upload(client: TestClient, filename: str, data: bytes):
    return client.post("/documents", files={"file": (filename, data)})


def test_upload_text_file_indexes_it(client: TestClient) -> None:
    response = upload(client, "leave.txt", LEAVE_TEXT)

    assert response.status_code == 201
    body = response.json()
    assert body["filename"] == "leave.txt"
    assert body["kind"] == "txt"
    assert body["page_count"] == 1
    assert body["chunk_count"] == 1
    assert len(body["document_id"]) == 16


def test_uploaded_document_appears_in_list(client: TestClient) -> None:
    created = upload(client, "leave.txt", LEAVE_TEXT).json()

    assert client.get("/documents").json() == [created]


def test_list_is_empty_before_any_upload(client: TestClient) -> None:
    response = client.get("/documents")

    assert response.status_code == 200
    assert response.json() == []


def test_upload_pdf_keeps_page_count(client: TestClient) -> None:
    pdf = make_pdf(["Annual leave is 14 days for new employees.", "Sick leave needs a certificate."])

    body = upload(client, "handbook.pdf", pdf).json()

    assert body["kind"] == "pdf"
    assert body["page_count"] == 2
    assert body["chunk_count"] == 2


def test_upload_sample_handbook_creates_several_chunks(client: TestClient) -> None:
    data = (SAMPLE_DOCS / "employee-handbook.md").read_bytes()

    body = upload(client, "employee-handbook.md", data).json()

    assert body["chunk_count"] >= 5
    assert client.get("/documents").json()[0]["chunk_count"] == body["chunk_count"]


def test_uploading_the_same_file_twice_does_not_duplicate(client: TestClient) -> None:
    first = upload(client, "leave.txt", LEAVE_TEXT).json()
    second = upload(client, "leave.txt", LEAVE_TEXT).json()

    assert first["document_id"] == second["document_id"]
    documents = client.get("/documents").json()
    assert len(documents) == 1
    assert documents[0]["chunk_count"] == 1


def test_filename_is_sanitised(client: TestClient) -> None:
    body = upload(client, "../../secret/leave.txt", LEAVE_TEXT).json()

    assert body["filename"] == "leave.txt"


def test_unsupported_type_returns_415(client: TestClient) -> None:
    response = upload(client, "tool.exe", b"MZ...")

    assert response.status_code == 415
    assert "supported" in response.json()["detail"]


def test_oversized_file_returns_413(make_client: ClientFactory) -> None:
    client = make_client(max_upload_bytes=100)

    assert upload(client, "ok.txt", b"x" * 100).status_code == 201
    assert upload(client, "big.txt", b"y" * 101).status_code == 413


def test_scanned_pdf_returns_422_with_reason(client: TestClient) -> None:
    response = upload(client, "scan.pdf", make_pdf(["", ""]))

    assert response.status_code == 422
    assert "Scanned PDFs are not supported" in response.json()["detail"]
    assert client.get("/documents").json() == []


def test_empty_file_returns_422(client: TestClient) -> None:
    assert upload(client, "empty.txt", b"").status_code == 422


def test_missing_file_field_returns_422(client: TestClient) -> None:
    assert client.post("/documents").status_code == 422


def test_delete_removes_only_that_document(client: TestClient) -> None:
    leave = upload(client, "leave.txt", LEAVE_TEXT).json()
    vpn = upload(client, "vpn.txt", VPN_TEXT).json()

    response = client.delete(f"/documents/{leave['document_id']}")

    assert response.status_code == 204
    assert client.get("/documents").json() == [vpn]


def test_delete_unknown_document_returns_404(client: TestClient) -> None:
    upload(client, "leave.txt", LEAVE_TEXT)

    assert client.delete("/documents/doesnotexist").status_code == 404


def test_unreachable_vector_database_returns_503(client: TestClient) -> None:
    # Port 1 is never listening, so the connection is refused immediately.
    unreachable = VectorStore(QdrantClient(url="http://127.0.0.1:1", timeout=1), "test_chunks")
    client.app.dependency_overrides[get_vector_store] = lambda: unreachable

    assert client.get("/documents").status_code == 503
    assert upload(client, "leave.txt", LEAVE_TEXT).status_code == 503
    assert client.delete("/documents/abc").status_code == 503
