from fastapi.testclient import TestClient
from qdrant_client import QdrantClient

from app.dependencies import get_vector_store
from app.vector_store import VectorStore
from tests.conftest import ClientFactory

DOCUMENTS = {
    "leave.txt": b"Annual leave: employees receive fourteen days of paid annual leave each year.",
    "vpn.txt": b"Remote work: employees must connect through the company VPN on public networks.",
    "reviews.txt": b"Performance reviews happen in June and December with the team lead.",
}


def index_documents(client: TestClient) -> dict[str, str]:
    """Upload the test documents and return their IDs by filename."""
    ids = {}
    for filename, data in DOCUMENTS.items():
        response = client.post("/documents", files={"file": (filename, data)})
        ids[filename] = response.json()["document_id"]
    return ids


def search(client: TestClient, question: str, **extra: object):
    return client.post("/search", json={"question": question, **extra})


def test_most_relevant_document_is_ranked_first(client: TestClient) -> None:
    index_documents(client)

    results = search(client, "How many days of paid annual leave do employees receive?").json()["results"]

    assert results[0]["filename"] == "leave.txt"


def test_each_question_finds_its_own_document(client: TestClient) -> None:
    index_documents(client)

    assert search(client, "connect through the company VPN").json()["results"][0]["filename"] == "vpn.txt"
    assert search(client, "performance reviews in June").json()["results"][0]["filename"] == "reviews.txt"


def test_results_carry_citation_metadata(client: TestClient) -> None:
    ids = index_documents(client)

    body = search(client, "paid annual leave").json()
    top = body["results"][0]

    assert body["question"] == "paid annual leave"
    assert top["document_id"] == ids["leave.txt"]
    assert top["page"] == 1
    assert top["chunk_index"] == 0
    assert top["text"] == DOCUMENTS["leave.txt"].decode()
    assert len(top["chunk_id"]) == 36
    assert 0.0 < top["score"] <= 1.0


def test_results_are_sorted_by_descending_score(client: TestClient) -> None:
    index_documents(client)

    scores = [result["score"] for result in search(client, "employees annual leave with the team").json()["results"]]

    assert len(scores) == 3
    assert scores == sorted(scores, reverse=True)


def test_top_k_limits_the_number_of_results(client: TestClient) -> None:
    index_documents(client)

    assert len(search(client, "employees", top_k=1).json()["results"]) == 1
    assert len(search(client, "employees", top_k=2).json()["results"]) == 2


def test_default_top_k_comes_from_settings(make_client: ClientFactory) -> None:
    client = make_client(retrieval_top_k=2)
    index_documents(client)

    assert len(search(client, "employees").json()["results"]) == 2


def test_minimum_score_filters_out_weak_matches(make_client: ClientFactory) -> None:
    question = "employees paid annual leave days"
    unfiltered = make_client()
    index_documents(unfiltered)
    best, second = [r["score"] for r in search(unfiltered, question).json()["results"]][:2]
    assert best > second > 0

    # Both clients share the same vector store; only the threshold differs.
    threshold = (best + second) / 2
    filtered = make_client(retrieval_min_score=threshold)
    results = search(filtered, question).json()["results"]

    assert [result["filename"] for result in results] == ["leave.txt"]


def test_unrelated_question_returns_nothing_above_the_threshold(make_client: ClientFactory) -> None:
    client = make_client(retrieval_min_score=0.5)
    index_documents(client)

    assert search(client, "quarterly revenue forecast spreadsheet").json()["results"] == []


def test_search_with_no_documents_returns_empty_list(client: TestClient) -> None:
    response = search(client, "anything")

    assert response.status_code == 200
    assert response.json()["results"] == []


def test_deleted_document_is_no_longer_retrieved(client: TestClient) -> None:
    ids = index_documents(client)

    client.delete(f"/documents/{ids['leave.txt']}")
    results = search(client, "paid annual leave").json()["results"]

    assert "leave.txt" not in [result["filename"] for result in results]


def test_question_is_trimmed(client: TestClient) -> None:
    assert search(client, "  paid leave  ").json()["question"] == "paid leave"


def test_invalid_requests_are_rejected(client: TestClient) -> None:
    assert search(client, "").status_code == 422
    assert search(client, "   ").status_code == 422
    assert search(client, "x" * 1001).status_code == 422
    assert search(client, "ok", top_k=0).status_code == 422
    assert search(client, "ok", top_k=21).status_code == 422
    assert client.post("/search", json={}).status_code == 422


def test_unreachable_vector_database_returns_503(client: TestClient) -> None:
    unreachable = VectorStore(QdrantClient(url="http://127.0.0.1:1", timeout=1), "test_chunks")
    client.app.dependency_overrides[get_vector_store] = lambda: unreachable

    assert search(client, "paid leave").status_code == 503
