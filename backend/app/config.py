"""Application settings, loaded from environment variables and an optional .env file."""

from functools import lru_cache
from typing import Literal, Self

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed configuration. Each field can be overridden by an env var of the same name."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Enterprise AI Knowledge Assistant API"
    environment: Literal["development", "test", "production"] = "development"
    cors_origins: list[str] = ["http://localhost:3000"]

    # Ingestion limits. Sizes are measured in characters, not tokens.
    max_upload_bytes: int = Field(default=10 * 1024 * 1024, gt=0)
    # Defaults chosen from the retrieval evaluation (see docs/evaluation.md).
    chunk_size: int = Field(default=400, gt=0)
    chunk_overlap: int = Field(default=60, ge=0)

    # Embeddings. Changing the model requires re-indexing every document.
    embedding_model: str = "intfloat/multilingual-e5-small"
    # The e5 models are trained with these prefixes; other models may need empty strings.
    embedding_query_prefix: str = "query: "
    embedding_passage_prefix: str = "passage: "

    # Retrieval. The minimum score is model-specific and must be calibrated by evaluation.
    retrieval_top_k: int = Field(default=5, ge=1, le=20)
    retrieval_min_score: float = Field(default=0.0, ge=-1.0, le=1.0)

    # Language model, served locally by Ollama. 127.0.0.1 instead of localhost avoids a
    # slow IPv6 lookup on Windows.
    ollama_url: str = "http://127.0.0.1:11434"
    llm_model: str = "gemma3:4b"
    # The first request also loads the model into memory, which can take a while.
    llm_timeout_seconds: float = Field(default=120, gt=0)
    llm_temperature: float = Field(default=0.0, ge=0.0, le=2.0)
    llm_context_tokens: int = Field(default=4096, ge=512)
    llm_max_output_tokens: int = Field(default=400, ge=16)

    # Vector database
    qdrant_url: str = "http://127.0.0.1:6333"
    qdrant_collection: str = "document_chunks"
    qdrant_timeout_seconds: int = Field(default=10, gt=0)

    @model_validator(mode="after")
    def check_overlap(self) -> Self:
        # A larger overlap would make neighbouring chunks mostly duplicates of each other.
        if self.chunk_overlap > self.chunk_size // 2:
            raise ValueError("chunk_overlap must be at most half of chunk_size")
        return self


@lru_cache
def get_settings() -> Settings:
    """Return one shared Settings instance (the .env file is read only once)."""
    return Settings()
