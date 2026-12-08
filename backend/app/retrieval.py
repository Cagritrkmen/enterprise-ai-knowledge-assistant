"""Retrieval: find the chunks most relevant to a question."""

from app.embeddings import Embedder
from app.vector_store import RetrievedChunk, VectorStore


def retrieve(
    question: str, embedder: Embedder, store: VectorStore, top_k: int, min_score: float
) -> list[RetrievedChunk]:
    """Embed the question with the same model used for indexing, then search by similarity."""
    query_vector = embedder.embed_query(question)
    return store.search(query_vector, top_k=top_k, min_score=min_score)
