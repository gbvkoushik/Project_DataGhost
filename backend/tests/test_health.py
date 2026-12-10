"""Tests for health, OpenAPI docs, and CORS configuration."""

from fastapi.testclient import TestClient


def test_health_endpoint(client: TestClient) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "DataGhost API"
    assert payload["database"] == "connected"
    assert payload["nlp_engine"] in {"presidio+spacy", "presidio+spacy_blank"}
    assert payload["gemini_configured"] is False
    assert payload["ai_byok_supported"] is True
    assert payload["boot_id"]
    assert "timestamp" in payload


def test_docs_and_openapi_available(client: TestClient) -> None:
    docs_response = client.get("/docs")
    assert docs_response.status_code == 200

    openapi_response = client.get("/openapi.json")
    assert openapi_response.status_code == 200
    schema = openapi_response.json()
    assert "/api/v1/health" in schema["paths"]
    assert "/api/v1/documents" in schema["paths"]
    assert "/api/v1/scans" in schema["paths"]
    assert "/api/v1/reports/{scan_id}" in schema["paths"]


def test_cors_allows_vite_dev_origin(client: TestClient) -> None:
    response = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"
