"""FastAPI application entry point. Run with: uvicorn app.main:app --reload"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.api.ask import router as ask_router
from app.api.documents import router as documents_router
from app.api.health import router as health_router
from app.api.search import router as search_router
from app.api.version import router as version_router
from app.config import get_settings


def create_app() -> FastAPI:
    """Application factory: builds a fresh app, which keeps tests isolated."""
    settings = get_settings()
    app = FastAPI(title=settings.app_name, version=__version__)

    # The browser blocks cross-origin calls (localhost:3000 -> localhost:8000)
    # unless the API explicitly lists the allowed origins.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["*"],
    )

    app.include_router(health_router)
    app.include_router(version_router)
    app.include_router(documents_router)
    app.include_router(search_router)
    app.include_router(ask_router)
    return app


app = create_app()
