"""Search endpoint: retrieval only, no answer generation."""

from dataclasses import asdict
from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.errors import store_unavailable
from app.config import Settings, get_settings
from app.dependencies import get_embedder, get_vector_store
from app.embeddings import Embedder
from app.retrieval import retrieve
from app.schemas import SearchRequest, SearchResponse, SearchResult
from app.vector_store import VECTOR_STORE_ERRORS, VectorStore

router = APIRouter(tags=["search"])


# POST instead of GET: the question travels in the body, so it does not end up in
# URLs, browser history or access logs.
@router.post("/search", response_model=SearchResponse)
def search(
    request: SearchRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    embedder: Annotated[Embedder, Depends(get_embedder)],
    store: Annotated[VectorStore, Depends(get_vector_store)],
) -> SearchResponse:
    top_k = request.top_k or settings.retrieval_top_k
    try:
        chunks = retrieve(
            request.question, embedder, store, top_k, settings.retrieval_min_score
        )
    except VECTOR_STORE_ERRORS as error:
        raise store_unavailable() from error
    return SearchResponse(
        question=request.question,
        results=[SearchResult(**asdict(chunk)) for chunk in chunks],
    )
