from fastapi.testclient import TestClient


def test_health(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "jobmatch-ai-service"}


def test_internal_health_forbidden_without_key(client: TestClient) -> None:
    response = client.get("/internal/health")
    assert response.status_code == 403


def test_internal_health_success_with_key(client: TestClient) -> None:
    headers = {"X-Internal-Key": "dev-internal-key-change-in-prod"}
    response = client.get("/internal/health", headers=headers)
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "ai-service"}
