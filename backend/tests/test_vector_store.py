import pytest
from qdrant_client import QdrantClient

from app.config import Settings
from app.ingestion.pipeline import prepare_document
from app.vector_store import EmbeddingDimensionMismatchError, VectorStore
from tests.fakes import FakeEmbedder

COLLECTION = "test_chunks"
TEXT = " ".join(f"Sentence number {i} explains rule {i} of the policy." for i in range(1, 41))


@pytest.fixture
def qdrant() -> QdrantClient:
    return QdrantClient(":memory:")


def prepare(chunk_size: int = 400, overlap: int = 60):
    settings = Settings(_env_file=None, chunk_size=chunk_size, chunk_overlap=overlap)
    document = prepare_document("policy.txt", TEXT.encode(), settings)
    vectors = FakeEmbedder().embed_passages([chunk.text for chunk in document.chunks])
    return document, vectors


def test_points_carry_source_metadata(qdrant: QdrantClient) -> None:
    store = VectorStore(qdrant, COLLECTION)
    document, vectors = prepare()

    store.upsert_document(document, vectors)

    first = document.chunks[0]
    point = qdrant.retrieve(COLLECTION, ids=[first.chunk_id], with_vectors=True)[0]
    assert point.payload == {
        "document_id": document.document_id,
        "filename": "policy.txt",
        "kind": "txt",
        "page_count": 1,
        "chunk_index": 0,
        "page": 1,
        "text": first.text,
    }
    assert len(point.vector) == FakeEmbedder.dimension


def test_reingesting_with_larger_chunks_removes_stale_points(qdrant: QdrantClient) -> None:
    store = VectorStore(qdrant, COLLECTION)
    small, small_vectors = prepare(chunk_size=200, overlap=40)
    large, large_vectors = prepare(chunk_size=800, overlap=120)
    assert len(small.chunks) > len(large.chunks)

    store.upsert_document(small, small_vectors)
    store.upsert_document(large, large_vectors)

    assert qdrant.count(COLLECTION, exact=True).count == len(large.chunks)
    assert store.list_documents()[0].chunk_count == len(large.chunks)


def test_collection_refuses_vectors_from_another_model(qdrant: QdrantClient) -> None:
    store = VectorStore(qdrant, COLLECTION)
    document, vectors = prepare()
    store.upsert_document(document, vectors)

    other_model_vectors = [vector + [0.0] for vector in vectors]

    with pytest.raises(EmbeddingDimensionMismatchError, match="256-dimensional"):
        store.upsert_document(document, other_model_vectors)


def test_vector_count_must_match_chunk_count(qdrant: QdrantClient) -> None:
    store = VectorStore(qdrant, COLLECTION)
    document, vectors = prepare(chunk_size=200, overlap=40)

    with pytest.raises(ValueError):
        store.upsert_document(document, vectors[:-1])


def test_delete_on_missing_collection_removes_nothing(qdrant: QdrantClient) -> None:
    assert VectorStore(qdrant, COLLECTION).delete_document("anything") == 0
    assert VectorStore(qdrant, COLLECTION).list_documents() == []
