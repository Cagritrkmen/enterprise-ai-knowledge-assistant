import platform

from fastapi.testclient import TestClient

from app import __version__


def test_version_returns_api_and_python_versions(client: TestClient) -> None:
    response = client.get("/version")

    assert response.status_code == 200
    assert response.json() == {
        "version": __version__,
        "python_version": platform.python_version(),
    }


def test_version_fields_are_not_empty(client: TestClient) -> None:
    body = client.get("/version").json()

    assert body["version"]
    assert body["python_version"]
