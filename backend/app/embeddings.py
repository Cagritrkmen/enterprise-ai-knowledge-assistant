"""Embedding providers: turn text into vectors whose distance reflects meaning."""

from typing import Protocol


class Embedder(Protocol):
    """What the rest of the app needs from an embedding model.

    A Protocol is Python's structural interface (like a TypeScript interface): any class
    with these members can be used, which lets tests supply a fast fake.
    """

    model_name: str
    dimension: int

    def embed_passages(self, texts: list[str]) -> list[list[float]]:
        """Embed document chunks for indexing."""
        ...

    def embed_query(self, text: str) -> list[float]:
        """Embed a user question for searching."""
        ...


class SentenceTransformerEmbedder:
    """Runs a sentence-transformers model locally. No text leaves the machine."""

    def __init__(self, model_name: str, query_prefix: str = "", passage_prefix: str = "") -> None:
        # Imported here because loading PyTorch takes seconds; the API should start
        # quickly and tests that use a fake embedder should not pay this cost.
        from sentence_transformers import SentenceTransformer

        self.model_name = model_name
        self._query_prefix = query_prefix
        self._passage_prefix = passage_prefix
        self._model = SentenceTransformer(model_name)
        dimension = self._model.get_embedding_dimension()
        if dimension is None:
            raise ValueError(f"Model {model_name} does not report an embedding dimension.")
        self.dimension = dimension

    def _encode(self, texts: list[str]) -> list[list[float]]:
        # Normalised vectors have length 1, so cosine similarity equals the dot product.
        vectors = self._model.encode(texts, normalize_embeddings=True, show_progress_bar=False)
        return vectors.tolist()

    def embed_passages(self, texts: list[str]) -> list[list[float]]:
        return self._encode([self._passage_prefix + text for text in texts])

    def embed_query(self, text: str) -> list[float]:
        return self._encode([self._query_prefix + text])[0]
