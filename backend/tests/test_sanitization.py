"""Tests for document sanitization across supported formats."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.services.document_parser import DocumentParser
from tests.conftest import (
    build_docx_bytes,
    build_jpg_bytes,
    build_pdf_bytes,
    build_pptx_bytes,
    build_xlsx_bytes,
)


def test_sanitize_docx_redacts_pii_and_strips_metadata(
    client: TestClient, test_settings: Settings
) -> None:
    upload_resp = client.post(
        "/api/v1/documents",
        files={
            "file": (
                "sensitive.docx",
                build_docx_bytes(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert upload_resp.status_code == 201
    doc_id = upload_resp.json()["id"]

    scan_resp = client.post("/api/v1/scans", json={"document_id": doc_id})
    assert scan_resp.status_code == 201
    scan_id = scan_resp.json()["id"]

    sanitize_resp = client.post(f"/api/v1/documents/{doc_id}/sanitize")
    assert sanitize_resp.status_code == 200
    san_data = sanitize_resp.json()
    assert san_data["document_id"] == doc_id
    assert san_data["sanitized_filename"] == "sensitive_sanitized.docx"
    assert san_data["redactions_applied"] >= 1
    assert san_data["metadata_fields_removed"] >= 1

    sanitized_file = Path(test_settings.SANITIZED_DIR) / f"{doc_id}_sanitized.docx"
    assert sanitized_file.exists()

    parsed = DocumentParser().parse(sanitized_file, "docx")
    combined_text = "\n".join(seg.text for seg in parsed.text_segments)
    assert "john.miller@example.com" not in combined_text
    assert "AKIAIOSFODNN7EXAMPLE" not in combined_text
    assert "[REDACTED]" in combined_text
    assert len(parsed.metadata_items) == 0

    # Report reflects sanitized state
    report_resp = client.get(f"/api/v1/reports/{scan_id}")
    assert report_resp.status_code == 200
    assert report_resp.json()["document"]["is_sanitized"] is True
    assert report_resp.json()["document"]["sanitized_filename"] == "sensitive_sanitized.docx"


def test_sanitize_pdf_xlsx_pptx_and_jpg(
    client: TestClient, test_settings: Settings
) -> None:
    # PDF
    pdf_id = client.post(
        "/api/v1/documents",
        files={"file": ("a.pdf", build_pdf_bytes(), "application/pdf")},
    ).json()["id"]
    pdf_san = client.post(f"/api/v1/documents/{pdf_id}/sanitize", json={})
    assert pdf_san.status_code == 200
    assert pdf_san.json()["redactions_applied"] >= 1
    assert pdf_san.json()["metadata_fields_removed"] >= 1
    assert pdf_san.json()["hidden_elements_removed"] >= 1
    parsed_pdf = DocumentParser().parse(
        Path(test_settings.SANITIZED_DIR) / f"{pdf_id}_sanitized.pdf", "pdf"
    )
    assert len(parsed_pdf.metadata_items) == 0
    assert len(parsed_pdf.hidden_items) == 0
    pdf_text = "\n".join(seg.text for seg in parsed_pdf.text_segments)
    assert "alice.smith@example.com" not in pdf_text
    assert "[REDACTED]" in pdf_text

    # XLSX
    xlsx_id = client.post(
        "/api/v1/documents",
        files={
            "file": (
                "b.xlsx",
                build_xlsx_bytes(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    ).json()["id"]
    xlsx_san = client.post(f"/api/v1/documents/{xlsx_id}/sanitize")
    assert xlsx_san.status_code == 200
    assert xlsx_san.json()["hidden_elements_removed"] >= 2
    parsed_xlsx = DocumentParser().parse(
        Path(test_settings.SANITIZED_DIR) / f"{xlsx_id}_sanitized.xlsx", "xlsx"
    )
    assert len(parsed_xlsx.hidden_items) == 0
    assert len(parsed_xlsx.metadata_items) == 0

    # PPTX
    pptx_id = client.post(
        "/api/v1/documents",
        files={
            "file": (
                "c.pptx",
                build_pptx_bytes(),
                "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            )
        },
    ).json()["id"]
    pptx_san = client.post(f"/api/v1/documents/{pptx_id}/sanitize")
    assert pptx_san.status_code == 200
    parsed_pptx = DocumentParser().parse(
        Path(test_settings.SANITIZED_DIR) / f"{pptx_id}_sanitized.pptx", "pptx"
    )
    assert len(parsed_pptx.hidden_items) == 0

    # JPG
    jpg_id = client.post(
        "/api/v1/documents",
        files={"file": ("d.jpg", build_jpg_bytes(), "image/jpeg")},
    ).json()["id"]
    jpg_san = client.post(f"/api/v1/documents/{jpg_id}/sanitize")
    assert jpg_san.status_code == 200
    assert jpg_san.json()["metadata_fields_removed"] >= 1
    parsed_jpg = DocumentParser().parse(
        Path(test_settings.SANITIZED_DIR) / f"{jpg_id}_sanitized.jpg", "jpg"
    )
    assert len(parsed_jpg.metadata_items) == 0


def test_sanitize_missing_document_returns_404(client: TestClient) -> None:
    resp = client.post("/api/v1/documents/00000000-0000-0000-0000-000000000000/sanitize")
    assert resp.status_code == 404
    assert resp.json()["detail"]["error_code"] == "RESOURCE_NOT_FOUND"


def test_download_and_delete_document_flow(
    client: TestClient, test_settings: Settings
) -> None:
    upload_resp = client.post(
        "/api/v1/documents",
        files={
            "file": (
                "cleanup.docx",
                build_docx_bytes(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert upload_resp.status_code == 201
    doc_id = upload_resp.json()["id"]

    # Download before sanitization returns 404
    assert client.get(f"/api/v1/documents/{doc_id}/download").status_code == 404

    # Scan & sanitize
    scan_id = client.post("/api/v1/scans", json={"document_id": doc_id}).json()["id"]
    san_resp = client.post(f"/api/v1/documents/{doc_id}/sanitize")
    assert san_resp.status_code == 200
    download_url = san_resp.json()["download_url"]
    assert download_url == f"/api/v1/documents/{doc_id}/download"

    # Download sanitized file
    dl_resp = client.get(download_url)
    assert dl_resp.status_code == 200
    assert "cleanup_sanitized.docx" in dl_resp.headers.get("content-disposition", "")
    assert len(dl_resp.content) > 0

    # Report includes download_url
    report_resp = client.get(f"/api/v1/reports/{scan_id}")
    assert report_resp.status_code == 200
    assert report_resp.json()["document"]["download_url"] == download_url

    # Delete removes files and DB records
    del_resp = client.delete(f"/api/v1/documents/{doc_id}")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True

    assert not (Path(test_settings.UPLOAD_DIR) / f"{doc_id}.docx").exists()
    assert not (Path(test_settings.SANITIZED_DIR) / f"{doc_id}_sanitized.docx").exists()
    assert client.get(f"/api/v1/scans/{scan_id}").status_code == 404
    assert client.get(download_url).status_code == 404
