"""Tests for optional BYOK Gemini AI key validation and scan enrichment."""

from fastapi.testclient import TestClient

from app.services.gemini_analyzer import (
    GeminiAnalysisResult,
    GeminiAnalyzerService,
    GeminiContextualFinding,
)
from tests.conftest import build_docx_bytes


def test_validate_gemini_key_missing_and_valid(client: TestClient, monkeypatch) -> None:
    # Missing key returns 400
    missing = client.post("/api/v1/ai/validate-key", json={})
    assert missing.status_code == 400
    assert missing.json()["detail"]["error_code"] == "VALIDATION_ERROR"

    def fake_validate(self, api_key: str) -> tuple[bool, str]:
        if api_key == "AIzaValidTestKey123":
            return True, "Gemini API key is valid for model 'gemini-3.5-flash-lite'."
        return False, "Gemini API key validation failed: API key not valid."

    monkeypatch.setattr(GeminiAnalyzerService, "validate_api_key", fake_validate)

    ok = client.post(
        "/api/v1/ai/validate-key",
        headers={"X-Gemini-Api-Key": "AIzaValidTestKey123"},
    )
    assert ok.status_code == 200
    assert ok.json()["valid"] is True

    bad = client.post(
        "/api/v1/ai/validate-key",
        json={"api_key": "AIzaBadKey"},
    )
    assert bad.status_code == 400
    assert bad.json()["detail"]["error_code"] == "VALIDATION_ERROR"


def test_scan_with_byok_gemini_header_enriches_findings_and_report(
    client: TestClient, monkeypatch
) -> None:
    def fake_analyze(self, api_key, filename, file_type, text_segments, metadata_items, hidden_items, file_path=None):
        assert api_key == "AIzaUserProvidedKey"
        return GeminiAnalysisResult(
            status="completed",
            model="gemini-3.5-flash-lite",
            executive_summary="Document discloses internal project codename and employee compensation.",
            findings=[
                GeminiContextualFinding(
                    category="pii",
                    entity_type="CONFIDENTIAL_COMPENSATION",
                    severity="high",
                    confidence=0.91,
                    masked_value="$18***00",
                    location="paragraph:1",
                    context_excerpt="Salary noted as $18***00",
                    remediation="Remove compensation details before external sharing.",
                )
            ],
            recommendations=["Remove compensation details before external sharing."],
        )

    monkeypatch.setattr(GeminiAnalyzerService, "analyze", fake_analyze)

    doc_id = client.post(
        "/api/v1/documents",
        files={
            "file": (
                "hr.docx",
                build_docx_bytes(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    ).json()["id"]

    scan_resp = client.post(
        "/api/v1/scans",
        headers={"X-Gemini-Api-Key": "AIzaUserProvidedKey"},
        json={"document_id": doc_id, "use_gemini": True},
    )
    assert scan_resp.status_code == 201
    scan_data = scan_resp.json()
    ai_summary = scan_data["summary"]["ai_analysis"]
    assert ai_summary["status"] == "completed"
    assert ai_summary["ai_findings_count"] == 1
    assert "compensation" in ai_summary["executive_summary"].lower()
    # Ensure user's API key is never echoed anywhere in scan JSON
    assert "AIzaUserProvidedKey" not in scan_resp.text

    findings_resp = client.get(f"/api/v1/scans/{scan_data['id']}/findings")
    assert findings_resp.status_code == 200
    assert any(
        f["entity_type"] == "CONFIDENTIAL_COMPENSATION"
        for f in findings_resp.json()["findings"]
    )

    report_resp = client.get(f"/api/v1/reports/{scan_data['id']}")
    assert report_resp.status_code == 200
    assert report_resp.json()["summary"]["ai_analysis"]["status"] == "completed"
    assert (
        "Remove compensation details before external sharing."
        in report_resp.json()["recommendations"]
    )


def test_scan_gracefully_handles_gemini_error(client: TestClient, monkeypatch) -> None:
    def fake_analyze_error(self, api_key, **kwargs):
        return GeminiAnalysisResult(
            status="error",
            model="gemini-3.5-flash-lite",
            error_message="Quota exceeded",
        )

    monkeypatch.setattr(GeminiAnalyzerService, "analyze", fake_analyze_error)

    doc_id = client.post(
        "/api/v1/documents",
        files={
            "file": (
                "hr.docx",
                build_docx_bytes(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    ).json()["id"]

    scan_resp = client.post(
        "/api/v1/scans",
        headers={"X-Gemini-Api-Key": "AIzaQuotaExceeded"},
        json={"document_id": doc_id},
    )
    assert scan_resp.status_code == 201
    scan_data = scan_resp.json()
    assert scan_data["status"] == "completed"
    assert scan_data["pii_count"] >= 1
    assert scan_data["summary"]["ai_analysis"]["status"] == "error"
    assert scan_data["summary"]["ai_analysis"]["error_message"] == "Quota exceeded"


def test_gemini_fallback_when_primary_model_returns_404(monkeypatch) -> None:
    calls: list[str] = []

    class FakeModels:
        def list(self):
            class M:
                def __init__(self, name: str):
                    self.name = name

            return [M("models/gemini-3.5-flash-lite")]

        def generate_content(self, model: str, contents, config):
            calls.append(model)
            if model == "gemini-2.5-flash":
                raise RuntimeError("404 NOT_FOUND: model no longer available")

            class Resp:
                text = "OK"

            return Resp()

    class FakeClient:
        def __init__(self, api_key: str):
            self.models = FakeModels()

    import app.services.gemini_analyzer as ga

    monkeypatch.setattr(ga.genai, "Client", FakeClient)
    svc = GeminiAnalyzerService(model_name="gemini-2.5-flash")
    valid, msg = svc.validate_api_key("AIzaTestFallback")
    assert valid is True
    assert svc.model_name == "gemini-3.5-flash-lite"
    assert "gemini-3.5-flash-lite" in msg
    assert calls == ["gemini-2.5-flash", "gemini-3.5-flash-lite"]
