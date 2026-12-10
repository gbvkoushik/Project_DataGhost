"""Tests for scan execution, findings retrieval, and scan reports."""

from fastapi.testclient import TestClient

from tests.conftest import (
    build_docx_bytes,
    build_jpg_bytes,
    build_pdf_bytes,
    build_png_bytes,
    build_pptx_bytes,
    build_xlsx_bytes,
)


def _upload(client: TestClient, filename: str, content: bytes, mime: str) -> str:
    resp = client.post(
        "/api/v1/documents",
        files={"file": (filename, content, mime)},
    )
    assert resp.status_code == 201
    return resp.json()["id"]


def test_full_docx_scan_findings_and_report_flow(client: TestClient) -> None:
    doc_id = _upload(
        client,
        "audit.docx",
        build_docx_bytes(),
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )

    scan_resp = client.post("/api/v1/scans", json={"document_id": doc_id})
    assert scan_resp.status_code == 201
    scan_data = scan_resp.json()
    scan_id = scan_data["id"]

    assert scan_data["document_id"] == doc_id
    assert scan_data["status"] == "completed"
    assert scan_data["pii_count"] >= 1
    assert scan_data["secret_count"] >= 1
    assert scan_data["metadata_leak_count"] >= 1
    assert scan_data["risk_level"] == "critical"

    # Retrieve scan summary
    get_scan_resp = client.get(f"/api/v1/scans/{scan_id}")
    assert get_scan_resp.status_code == 200
    assert get_scan_resp.json()["id"] == scan_id

    # Retrieve all findings
    findings_resp = client.get(f"/api/v1/scans/{scan_id}/findings")
    assert findings_resp.status_code == 200
    findings_data = findings_resp.json()
    assert findings_data["total"] == scan_data["total_findings"]
    assert any(item["entity_type"] == "EMAIL_ADDRESS" for item in findings_data["findings"])
    assert any(item["entity_type"] == "AWS_ACCESS_KEY" for item in findings_data["findings"])
    # Ensure raw AWS key is masked in API response
    for item in findings_data["findings"]:
        assert "AKIAIOSFODNN7EXAMPLE" not in item["masked_value"]

    # Filter findings by category
    secret_resp = client.get(f"/api/v1/scans/{scan_id}/findings?category=secret")
    assert secret_resp.status_code == 200
    assert secret_resp.json()["total"] >= 1
    assert all(f["category"] == "secret" for f in secret_resp.json()["findings"])

    # Retrieve report
    report_resp = client.get(f"/api/v1/reports/{scan_id}")
    assert report_resp.status_code == 200
    report = report_resp.json()
    assert report["scan_id"] == scan_id
    assert report["document"]["id"] == doc_id
    assert report["document"]["is_sanitized"] is False
    assert len(report["recommendations"]) >= 1


def test_scan_detects_hidden_leaks_across_formats(client: TestClient) -> None:
    # PDF with annotation + metadata
    pdf_id = _upload(client, "doc.pdf", build_pdf_bytes(), "application/pdf")
    pdf_scan = client.post("/api/v1/scans", json={"document_id": pdf_id}).json()
    assert pdf_scan["metadata_leak_count"] >= 1
    assert pdf_scan["hidden_data_count"] >= 1

    # XLSX with hidden worksheet + cell comment
    xlsx_id = _upload(
        client,
        "sheet.xlsx",
        build_xlsx_bytes(),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    xlsx_scan = client.post("/api/v1/scans", json={"document_id": xlsx_id}).json()
    assert xlsx_scan["hidden_data_count"] >= 2
    assert "HIDDEN_WORKSHEET" in xlsx_scan["summary"]["hidden_leak_indicators"]

    # PPTX with speaker notes
    pptx_id = _upload(
        client,
        "deck.pptx",
        build_pptx_bytes(),
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    )
    pptx_scan = client.post("/api/v1/scans", json={"document_id": pptx_id}).json()
    assert "SPEAKER_NOTES" in pptx_scan["summary"]["hidden_leak_indicators"]

    # JPG with EXIF metadata
    jpg_id = _upload(client, "photo.jpg", build_jpg_bytes(), "image/jpeg")
    jpg_scan = client.post("/api/v1/scans", json={"document_id": jpg_id}).json()
    assert jpg_scan["metadata_leak_count"] >= 1

    # PNG with text chunk metadata
    png_id = _upload(client, "image.png", build_png_bytes(), "image/png")
    png_scan = client.post("/api/v1/scans", json={"document_id": png_id}).json()
    assert png_scan["metadata_leak_count"] >= 1


def test_not_found_errors(client: TestClient) -> None:
    missing_id = "00000000-0000-0000-0000-000000000000"
    assert client.post("/api/v1/scans", json={"document_id": missing_id}).status_code == 404
    assert client.get(f"/api/v1/scans/{missing_id}").status_code == 404
    assert client.get(f"/api/v1/scans/{missing_id}/findings").status_code == 404
    assert client.get(f"/api/v1/reports/{missing_id}").status_code == 404


def test_real_world_global_pii_and_secrets_detection(client: TestClient) -> None:
    content = build_docx_bytes(
        paragraphs=[
            "Applicant PAN: ABCDE1234F and Aadhaar: 2345 6789 0123.",
            "Reimbursement handle: rahul.verma@oksbi",
            "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9_longtoken123",
            "db_password=SuperSecretPass99!",
            "Backup key: AIzaSyDummyTestKey12345678901234567890123",
        ]
    )
    doc_id = _upload(
        client,
        "global_resume.docx",
        content,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )
    scan_resp = client.post("/api/v1/scans", json={"document_id": doc_id})
    assert scan_resp.status_code == 201
    scan_id = scan_resp.json()["id"]

    findings = client.get(f"/api/v1/scans/{scan_id}/findings").json()["findings"]
    entity_types = {f["entity_type"] for f in findings}
    assert "IN_PAN" in entity_types
    assert "IN_AADHAAR" in entity_types
    assert "UPI_ID" in entity_types
    assert "BEARER_TOKEN" in entity_types
    assert "PASSWORD_EXPOSURE" in entity_types
    assert "API_KEY" in entity_types


def test_risk_score_scales_differently_across_exposure_levels(client: TestClient) -> None:
    # 1. Clean document (no metadata, no PII) -> score 0
    clean_id = _upload(
        client,
        "clean.docx",
        build_docx_bytes(paragraphs=["Quarterly meeting agenda approved."], author=""),
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )
    clean_scan = client.post("/api/v1/scans", json={"document_id": clean_id}).json()
    assert clean_scan["risk_score"] < 15.0
    assert clean_scan["risk_level"] == "low"

    # 2. Many repeated low/medium PII entries should NOT saturate at 100
    many_names_id = _upload(
        client,
        "directory.docx",
        build_docx_bytes(
            paragraphs=[f"Contact person_{i}@example.com for team {i}." for i in range(15)],
            author="HR Coordinator",
        ),
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )
    dir_scan = client.post("/api/v1/scans", json={"document_id": many_names_id}).json()
    assert 15.0 <= dir_scan["risk_score"] < 60.0
    assert dir_scan["risk_level"] in {"medium", "high"}

    # 3. Critical secrets score higher than directory without secrets
    critical_id = _upload(
        client,
        "secrets.docx",
        build_docx_bytes(),
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )
    crit_scan = client.post("/api/v1/scans", json={"document_id": critical_id}).json()
    assert crit_scan["risk_score"] > dir_scan["risk_score"]
    assert crit_scan["risk_score"] < 100.0
    assert crit_scan["risk_level"] == "critical"
