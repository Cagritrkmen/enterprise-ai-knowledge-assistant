"""Version endpoint: reports the API version and the Python runtime it is running on."""

import platform

from fastapi import APIRouter

from app import __version__
from app.schemas import VersionResponse

router = APIRouter(tags=["meta"])


@router.get("/version", response_model=VersionResponse)
def version() -> VersionResponse:
    return VersionResponse(
        version=__version__,
        python_version=platform.python_version(),
    )
