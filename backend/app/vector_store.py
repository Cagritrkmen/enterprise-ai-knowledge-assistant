"""Vector storage in Qdrant: one point per chunk, with its source metadata as payload."""

from dataclasses import dataclass

from qdrant_client import QdrantClient
from qdrant_client import models as qm

from app.ingestion.models import PreparedDocument

SCROLL_PAGE_SIZE = 256


class EmbeddingDimensionMismatchError(Exception):
    """The collection was created for a different embedding model."""


@dataclass(frozen=True)
class StoredDocument:
    document_id: str
    filename: str
    kind: str
    page_count: int
    chunk_count: int


class VectorStore:
    def __init__(self, client: QdrantClient, collection: str) -> None:
        self._client = client
        self._collection = collection

    def ensure_collection(self, dimension: int) -> None:
        """Create the collection if needed, and refuse to mix embedding dimensions."""
        if not self._client.collection_exists(self._collection):
            self._client.create_collection(
                self._collection,
                vectors_config=qm.VectorParams(size=dimension, distance=qm.Distance.COSINE),
            )
            # Index the field we filter on, so deleting a document does not scan every point.
            self._client.create_payload_index(
                self._collection, "document_id", field_schema=qm.PayloadSchemaType.KEYWORD
            )
            return

        vectors = self._client.get_collection(self._collection).config.params.vectors
        existing = vectors.size if isinstance(vectors, qm.VectorParams) else None
        if existing != dimension:
            raise EmbeddingDimensionMismatchError(
                f"Collection '{self._collection}' stores {existing}-dimensional vectors but the "
                f"embedding model produces {dimension}. Re-index with a new collection."
            )

    def upsert_document(self, document: PreparedDocument, vectors: list[list[float]]) -> None:
        """Store all chunks of a document, replacing any earlier version of it."""
        if not vectors or len(vectors) != len(document.chunks):
            raise ValueError("Each chunk needs exactly one vector.")
        self.ensure_collection(dimension=len(vectors[0]))
        # Remove old chunks first: with different chunk settings the count may have shrunk.
        self.delete_document(document.document_id)
        points = [
            qm.PointStruct(
                id=chunk.chunk_id,
                vector=vector,
                payload={
                    "document_id": document.document_id,
                    "filename": document.filename,
                    "kind": document.kind,
                    "page_count": document.page_count,
                    "chunk_index": chunk.index,
                    "page": chunk.page,
                    "text": chunk.text,
                },
            )
            for chunk, vector in zip(document.chunks, vectors)
        ]
        self._client.upsert(self._collection, points=points, wait=True)

    def delete_document(self, document_id: str) -> int:
        """Delete every chunk of a document. Returns how many chunks were removed."""
        if not self._client.collection_exists(self._collection):
            return 0
        selector = _document_filter(document_id)
        removed = self._client.count(self._collection, count_filter=selector, exact=True).count
        if removed:
            self._client.delete(
                self._collection, points_selector=qm.FilterSelector(filter=selector), wait=True
            )
        return removed

    def list_documents(self) -> list[StoredDocument]:
        """Derive the document list from chunk payloads (Qdrant is the single source of truth).

        This reads every point's metadata, which is fine for a small local demo but would
        need a separate document table at larger scale.
        """
        if not self._client.collection_exists(self._collection):
            return []
        found: dict[str, StoredDocument] = {}
        offset = None
        while True:
            points, offset = self._client.scroll(
                self._collection,
                limit=SCROLL_PAGE_SIZE,
                offset=offset,
                with_payload=["document_id", "filename", "kind", "page_count"],
                with_vectors=False,
            )
            for point in points:
                payload = point.payload or {}
                document_id = payload["document_id"]
                previous = found.get(document_id)
                found[document_id] = StoredDocument(
                    document_id=document_id,
                    filename=payload["filename"],
                    kind=payload["kind"],
                    page_count=payload["page_count"],
                    chunk_count=(previous.chunk_count if previous else 0) + 1,
                )
            if offset is None:
                break
        return sorted(found.values(), key=lambda document: document.filename.lower())


def _document_filter(document_id: str) -> qm.Filter:
    return qm.Filter(
        must=[qm.FieldCondition(key="document_id", match=qm.MatchValue(value=document_id))]
    )
