"""Question answering endpoint: retrieval followed by grounded generation."""

from dataclasses import asdict
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.errors import store_unavailable
from app.config import Settings, get_settings
from app.dependencies import get_embedder, get_llm, get_vector_store
from app.embeddings import Embedder
from app.generation import generate_answer
from app.llm import LLMClient, LLMResponseError, LLMUnavailableError
from app.retrieval import retrieve
from app.schemas import AskResponse, CitationResponse, SearchRequest
from app.vector_store import VECTOR_STORE_ERRORS, VectorStore

router = APIRouter(tags=["ask"])


@router.post("/ask", response_model=AskResponse)
def ask(
    request: SearchRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    embedder: Annotated[Embedder, Depends(get_embedder)],
    store: Annotated[VectorStore, Depends(get_vector_store)],
    llm: Annotated[LLMClient, Depends(get_llm)],
) -> AskResponse:
    top_k = request.top_k or settings.retrieval_top_k
    try:
        chunks = retrieve(
            request.question, embedder, store, top_k, settings.retrieval_min_score
        )
    except VECTOR_STORE_ERRORS as error:
        raise store_unavailable() from error

    try:
        result = generate_answer(request.question, chunks, llm)
    except LLMUnavailableError as error:
        # The detail is deliberately generic: the underlying error may contain internal URLs.
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "The language model is not reachable."
        ) from error
    except LLMResponseError as error:
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY, "The language model returned an unusable response."
        ) from error

    return AskResponse(
        question=request.question,
        answer=result.answer,
        abstained=result.abstained,
        abstain_reason=result.abstain_reason,
        citations=[
            CitationResponse(marker=citation.marker, **asdict(citation.chunk))
            for citation in result.citations
        ],
        retrieved_count=len(chunks),
        model=llm.model_name,
    )
