"""Shared resources that endpoints receive through FastAPI's dependency injection."""

from functools import lru_cache

from qdrant_client import QdrantClient

from app.config import get_settings
from app.embeddings import Embedder, SentenceTransformerEmbedder
from app.llm import LLMClient, OllamaClient
from app.vector_store import VectorStore


@lru_cache
def get_embedder() -> Embedder:
    """Load the embedding model once, on first use (it takes a few seconds)."""
    settings = get_settings()
    return SentenceTransformerEmbedder(
        settings.embedding_model,
        query_prefix=settings.embedding_query_prefix,
        passage_prefix=settings.embedding_passage_prefix,
    )


@lru_cache
def get_qdrant_client() -> QdrantClient:
    settings = get_settings()
    return QdrantClient(url=settings.qdrant_url, timeout=settings.qdrant_timeout_seconds)


@lru_cache
def get_llm() -> LLMClient:
    settings = get_settings()
    return OllamaClient(
        base_url=settings.ollama_url,
        model_name=settings.llm_model,
        timeout_seconds=settings.llm_timeout_seconds,
        temperature=settings.llm_temperature,
        context_tokens=settings.llm_context_tokens,
        max_output_tokens=settings.llm_max_output_tokens,
    )


def get_vector_store() -> VectorStore:
    # Does not touch the embedding model, so listing and deleting stay fast.
    return VectorStore(get_qdrant_client(), get_settings().qdrant_collection)
