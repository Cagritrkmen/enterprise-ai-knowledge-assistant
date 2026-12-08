"""Pydantic models that define the shape of API responses."""

from typing import Literal

from pydantic import BaseModel, Field, field_validator


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
    environment: str


class VersionResponse(BaseModel):
    version: str
    python_version: str


class SearchRequest(BaseModel):
    # Whitespace is stripped first, so a question of only spaces is rejected.
    question: str = Field(min_length=1, max_length=1000)
    top_k: int | None = Field(default=None, ge=1, le=20)

    @field_validator("question", mode="before")
    @classmethod
    def strip_question(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value


class SearchResult(BaseModel):
    chunk_id: str
    document_id: str
    filename: str
    page: int
    chunk_index: int
    text: str
    score: float


class SearchResponse(BaseModel):
    question: str
    results: list[SearchResult]


class CitationResponse(SearchResult):
    # The number that appears in the answer text as [marker].
    marker: int


class AskResponse(BaseModel):
    question: str
    # Empty when the assistant abstained.
    answer: str
    abstained: bool
    abstain_reason: Literal["no_sources", "model_declined", "no_valid_citations"] | None
    # Only sources that the answer cites, each verified against the retrieved chunks.
    citations: list[CitationResponse]
    retrieved_count: int
    model: str


class DocumentResponse(BaseModel):
    document_id: str
    filename: str
    kind: Literal["pdf", "txt", "md"]
    page_count: int
    chunk_count: int
