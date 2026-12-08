"""Shared pytest fixtures."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app


@pytest.fixture
def client() -> Iterator[TestClient]:
    """An in-process HTTP client with predictable test settings (no real server, no .env)."""
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        _env_file=None, environment="test"
    )
    with TestClient(app) as test_client:
        yield test_client
