"""Shared pytest fixtures."""

from collections.abc import Callable, Iterator

import pytest
from fastapi.testclient import TestClient
from qdrant_client import QdrantClient

from app.config import Settings, get_settings
from app.dependencies import get_embedder, get_llm, get_vector_store
from app.main import create_app
from app.vector_store import VectorStore
from tests.fakes import FakeEmbedder, FakeLLM

ClientFactory = Callable[..., TestClient]


@pytest.fixture
def vector_store() -> VectorStore:
    """A real Qdrant engine running in memory: no server needed, nothing persisted."""
    return VectorStore(QdrantClient(":memory:"), "test_chunks")


@pytest.fixture
def llm() -> FakeLLM:
    """A scripted language model. By default it declines to answer."""
    return FakeLLM()


@pytest.fixture
def make_client(vector_store: VectorStore, llm: FakeLLM) -> Iterator[ClientFactory]:
    """Build an in-process API client. Keyword arguments override individual settings."""
    clients: list[TestClient] = []

    def factory(**settings_overrides: object) -> TestClient:
        app = create_app()
        # Replace real settings, the models and the database with test versions.
        app.dependency_overrides[get_settings] = lambda: Settings(
            _env_file=None, environment="test", **settings_overrides
        )
        app.dependency_overrides[get_embedder] = FakeEmbedder
        app.dependency_overrides[get_vector_store] = lambda: vector_store
        app.dependency_overrides[get_llm] = lambda: llm
        client = TestClient(app)
        clients.append(client)
        return client

    yield factory
    for client in clients:
        client.close()


@pytest.fixture
def client(make_client: ClientFactory) -> TestClient:
    return make_client()
