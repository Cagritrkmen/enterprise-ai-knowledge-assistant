"""HTTP errors shared by several routers."""

from fastapi import HTTPException, status


def store_unavailable() -> HTTPException:
    return HTTPException(
        status.HTTP_503_SERVICE_UNAVAILABLE, "The vector database is not reachable."
    )
