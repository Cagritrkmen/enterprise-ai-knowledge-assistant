"""Document endpoints: upload and index a file, list indexed documents, delete one."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile, status
from qdrant_client.http.exceptions import ResponseHandlingException, UnexpectedResponse

from app.config import Settings, get_settings
from app.dependencies import get_embedder, get_vector_store
from app.embeddings import Embedder
from app.ingestion.errors import (
    FileTooLargeError,
    IngestionError,
    UnsupportedFileTypeError,
)
from app.ingestion.pipeline import prepare_document
from app.schemas import DocumentResponse
from app.vector_store import StoredDocument, VectorStore

router = APIRouter(prefix="/documents", tags=["documents"])

SettingsDep = Annotated[Settings, Depends(get_settings)]
EmbedderDep = Annotated[Embedder, Depends(get_embedder)]
StoreDep = Annotated[VectorStore, Depends(get_vector_store)]

# Raised by the Qdrant client when the database is down or answers with an error.
VECTOR_STORE_ERRORS = (ResponseHandlingException, UnexpectedResponse, ConnectionError, TimeoutError)


def _store_unavailable() -> HTTPException:
    return HTTPException(
        status.HTTP_503_SERVICE_UNAVAILABLE, "The vector database is not reachable."
    )


def _status_for(error: IngestionError) -> int:
    if isinstance(error, FileTooLargeError):
        return status.HTTP_413_CONTENT_TOO_LARGE
    if isinstance(error, UnsupportedFileTypeError):
        return status.HTTP_415_UNSUPPORTED_MEDIA_TYPE
    # Empty, scanned, corrupted or undecodable files: the request was understood but unusable.
    return status.HTTP_422_UNPROCESSABLE_CONTENT


def _to_response(document: StoredDocument) -> DocumentResponse:
    return DocumentResponse(
        document_id=document.document_id,
        filename=document.filename,
        kind=document.kind,
        page_count=document.page_count,
        chunk_count=document.chunk_count,
    )


# Plain `def` endpoints run in a worker thread, so CPU-heavy embedding does not block
# the event loop that serves other requests.
@router.post("", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
def upload_document(
    file: UploadFile, settings: SettingsDep, embedder: EmbedderDep, store: StoreDep
) -> DocumentResponse:
    # Read one byte more than the limit: enough to detect an oversized file without
    # loading all of it into memory.
    data = file.file.read(settings.max_upload_bytes + 1)
    try:
        document = prepare_document(file.filename or "", data, settings)
    except IngestionError as error:
        raise HTTPException(_status_for(error), str(error)) from error

    vectors = embedder.embed_passages([chunk.text for chunk in document.chunks])
    try:
        store.upsert_document(document, vectors)
    except VECTOR_STORE_ERRORS as error:
        raise _store_unavailable() from error

    return DocumentResponse(
        document_id=document.document_id,
        filename=document.filename,
        kind=document.kind,
        page_count=document.page_count,
        chunk_count=len(document.chunks),
    )


@router.get("", response_model=list[DocumentResponse])
def list_documents(store: StoreDep) -> list[DocumentResponse]:
    try:
        return [_to_response(document) for document in store.list_documents()]
    except VECTOR_STORE_ERRORS as error:
        raise _store_unavailable() from error


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(document_id: str, store: StoreDep) -> Response:
    try:
        removed = store.delete_document(document_id)
    except VECTOR_STORE_ERRORS as error:
        raise _store_unavailable() from error
    if removed == 0:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Document not found.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
