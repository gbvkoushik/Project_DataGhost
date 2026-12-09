"""Tests for multi-format document upload and validation."""

from fastapi.testclient import TestClient
import pytest

from tests.conftest import (
    build_docx_bytes,
    build_jpg_bytes,
    build_pdf_bytes,
    build_png_bytes,
    build_pptx_bytes,
    build_xlsx_bytes,
)


@pytest.mark.parametrize(
    ("filename", "content_type", "builder", "expected_type"),
    [
        ("sample.pdf", "application/pdf", build_pdf_bytes, "pdf"),
        (
            "sample.docx",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            build_docx_bytes,
            "docx",
        ),
        (
            "sample.xlsx",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            build_xlsx_bytes,
            "xlsx",
        ),
        (
            "sample.pptx",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            build_pptx_bytes,
            "pptx",
        ),
        ("sample.jpg", "image/jpeg", build_jpg_bytes, "jpg"),
        ("sample.jpeg", "image/jpeg", build_jpg_bytes, "jpg"),
        ("sample.png", "image/png", build_png_bytes, "png"),
    ],
)
def test_upload_supported_formats(
    client: TestClient,
    filename: str,
    content_type: str,
    builder,
    expected_type: str,
) -> None:
    data = builder()
    response = client.post(
        "/api/v1/documents",
        files={"file": (filename, data, content_type)},
    )
    assert response.status_code == 201
    payload = response.json()
    assert payload["id"]
    assert payload["filename"] == filename
    assert payload["file_type"] == expected_type
    assert payload["file_size"] == len(data)
    assert len(payload["sha256_hash"]) == 64


def test_upload_rejects_unsupported_extension(client: TestClient) -> None:
    response = client.post(
        "/api/v1/documents",
        files={"file": ("notes.txt", b"plain text", "text/plain")},
    )
    assert response.status_code == 415
    detail = response.json()["detail"]
    assert detail["error_code"] == "UNSUPPORTED_FILE_TYPE"


def test_upload_rejects_empty_file(client: TestClient) -> None:
    response = client.post(
        "/api/v1/documents",
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert response.status_code == 400
    detail = response.json()["detail"]
    assert detail["error_code"] == "VALIDATION_ERROR"


def test_upload_rejects_oversized_file(client: TestClient) -> None:
    # test_settings configures MAX_FILE_SIZE_MB = 1
    oversized = b"%PDF-1.4\n" + (b"A" * (1024 * 1024 + 100))
    response = client.post(
        "/api/v1/documents",
        files={"file": ("huge.pdf", oversized, "application/pdf")},
    )
    assert response.status_code == 413
    detail = response.json()["detail"]
    assert detail["error_code"] == "FILE_TOO_LARGE"


def test_upload_rejects_spoofed_pdf_signature(client: TestClient) -> None:
    response = client.post(
        "/api/v1/documents",
        files={"file": ("fake.pdf", b"not-actually-a-pdf", "application/pdf")},
    )
    assert response.status_code == 400
    assert response.json()["detail"]["error_code"] == "VALIDATION_ERROR"
