# DataGhost Backend API Contract

**Version:** `1.0.0`  
**Base URL (Local Development):** `http://localhost:8000`  
**API Prefix:** `/api/v1`  
**Interactive Docs:** `http://localhost:8000/docs` (Swagger UI) and `http://localhost:8000/redoc` (ReDoc)  
**CORS Origin (Local Development):** `http://localhost:5173` (and `http://127.0.0.1:5173`)

---

## General Conventions

### Content Types
- File uploads use `multipart/form-data`.
- All other request bodies and all responses use `application/json`.
- All timestamps are ISO 8601 UTC strings (e.g. `"2026-12-08T14:45:00Z"`).
- All resource IDs (`document_id`, `scan_id`, `finding.id`, `report_id`) are UUID strings.

### Standard Error Format
Domain and validation errors thrown by the API use this JSON structure:

```json
{
  "detail": {
    "error_code": "RESOURCE_NOT_FOUND",
    "message": "Document with id '1234' was not found.",
    "details": {
      "resource": "Document",
      "id": "1234"
    }
  }
}
```

FastAPI schema/request validation errors return HTTP `422 Unprocessable Content` with FastAPI's standard `detail` array.

### Common Enumerations
- `file_type`: `"pdf" | "docx" | "xlsx" | "pptx" | "jpg" | "png"`
- `scan.status`: `"pending" | "processing" | "completed" | "failed"`
- `risk_level`: `"low" | "medium" | "high" | "critical"`
- `finding.category`: `"pii" | "secret" | "metadata" | "hidden_data"`
- `finding.severity`: `"low" | "medium" | "high" | "critical"`

---

## Endpoints

### 1. Health Check
Check backend service availability, database connectivity, NLP engine status, and Gemini AI availability.

- **Method:** `GET`
- **Path:** `/api/v1/health`
- **Request Body:** None

#### Success Response (`200 OK`)
```json
{
  "status": "ok",
  "service": "DataGhost API",
  "version": "1.0.0",
  "environment": "development",
  "database": "connected",
  "nlp_engine": "presidio+spacy",
  "gemini_configured": false,
  "ai_byok_supported": true,
  "boot_id": "a4d9c0f2-7c8b-4e19-9a3f-1234567890ab",
  "timestamp": "2026-12-08T14:45:00.123456Z"
}
```

#### Error Response (`503 Service Unavailable`)
Returned when the database connection check fails:
```json
{
  "status": "degraded",
  "service": "DataGhost API",
  "version": "1.0.0",
  "environment": "development",
  "database": "disconnected",
  "nlp_engine": "presidio+spacy",
  "gemini_configured": false,
  "ai_byok_supported": true,
  "boot_id": "a4d9c0f2-7c8b-4e19-9a3f-1234567890ab",
  "timestamp": "2026-12-08T14:45:00.123456Z"
}
```

---

### 1b. Validate Gemini API Key (Optional BYOK)
Verify a user-supplied Google Gemini API key before running scans. The key is never persisted on the server.

- **Method:** `POST`
- **Path:** `/api/v1/ai/validate-key`
- **Headers:** `X-Gemini-Api-Key: <user-gemini-key>` *(preferred)*
- **Request Body (optional if header is supplied):**
```json
{
  "api_key": "AIza..."
}
```

#### Success Response (`200 OK`)
```json
{
  "valid": true,
  "model": "gemini-3.5-flash-lite",
  "message": "Gemini API key is valid for model 'gemini-3.5-flash-lite'."
}
```

#### Error Response (`400 Bad Request`)
```json
{
  "detail": {
    "error_code": "VALIDATION_ERROR",
    "message": "Gemini API key validation failed: ...",
    "details": {
      "model": "gemini-3.5-flash-lite"
    }
  }
}
```

---

### 2. Upload Document
Upload a document for privacy and hidden-data inspection.

- **Method:** `POST`
- **Path:** `/api/v1/documents`
- **Content-Type:** `multipart/form-data`
- **Form Fields:**
  - `file` *(required)*: Binary file upload. Supported formats: `.pdf`, `.docx`, `.xlsx`, `.pptx`, `.jpg` (or `.jpeg`, normalized to `jpg`), `.png`.
  - Maximum file size: `25 MB` (configurable via `MAX_FILE_SIZE_MB`).

#### Success Response (`201 Created`)
```json
{
  "id": "6f52c87b-4f16-4f5f-9464-4821a774bb18",
  "filename": "quarterly_report.pdf",
  "file_type": "pdf",
  "mime_type": "application/pdf",
  "file_size": 24512,
  "sha256_hash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "created_at": "2026-12-08T14:46:10.451200Z",
  "message": "Document uploaded successfully."
}
```

#### Error Responses
- **`400 Bad Request`** (empty file or invalid file signature):
```json
{
  "detail": {
    "error_code": "VALIDATION_ERROR",
    "message": "Uploaded file is empty.",
    "details": {}
  }
}
```
- **`413 Content Too Large`** (exceeds `MAX_FILE_SIZE_MB`):
```json
{
  "detail": {
    "error_code": "FILE_TOO_LARGE",
    "message": "Uploaded file exceeds maximum allowed size of 25 MB.",
    "details": {
      "size_bytes": 27262976,
      "max_size_bytes": 26214400
    }
  }
}
```
- **`415 Unsupported Media Type`** (unsupported file extension):
```json
{
  "detail": {
    "error_code": "UNSUPPORTED_FILE_TYPE",
    "message": "File type 'txt' is not supported.",
    "details": {
      "received_extension": "txt",
      "allowed_extensions": ["pdf", "docx", "xlsx", "pptx", "jpg", "png"]
    }
  }
}
```

---

### 3. Start Document Scan
Run a privacy, secret, metadata, and hidden-data leakage scan on an uploaded document, with optional contextual & visual Gemini AI analysis.

- **Method:** `POST`
- **Path:** `/api/v1/scans`
- **Content-Type:** `application/json`
- **Optional Header:** `X-Gemini-Api-Key: <user-gemini-key>` *(recommended way to pass a user's Gemini key; overrides server `GEMINI_API_KEY` if set, and is never stored on the server)*

#### Request Body
```json
{
  "document_id": "6f52c87b-4f16-4f5f-9464-4821a774bb18",
  "include_metadata": true,
  "include_hidden_data": true,
  "use_gemini": true
}
```
- `document_id` *(string, required)*: UUID returned by `POST /api/v1/documents`.
- `include_metadata` *(boolean, optional, default `true`)*: Scan document/EXIF metadata.
- `include_hidden_data` *(boolean, optional, default `true`)*: Scan comments, hidden sheets/rows/columns, speaker notes, annotations, and embedded files.
- `use_gemini` *(boolean, optional, default `true`)*: Run Gemini AI contextual analysis if an API key is provided via header, `gemini_api_key` body field, or server `.env`.
- `gemini_api_key` *(string | null, optional)*: Fallback field if caller cannot set `X-Gemini-Api-Key` header.

#### Success Response (`201 Created`)
```json
{
  "id": "b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311",
  "document_id": "6f52c87b-4f16-4f5f-9464-4821a774bb18",
  "filename": "quarterly_report.pdf",
  "file_type": "pdf",
  "status": "completed",
  "risk_score": 54.0,
  "risk_level": "critical",
  "total_findings": 4,
  "pii_count": 2,
  "secret_count": 1,
  "metadata_leak_count": 1,
  "hidden_data_count": 0,
  "summary": {
    "by_severity": {
      "critical": 1,
      "high": 0,
      "medium": 3,
      "low": 0
    },
    "by_category": {
      "pii": 2,
      "secret": 1,
      "metadata": 1,
      "hidden_data": 0
    },
    "by_entity_type": {
      "EMAIL_ADDRESS": 1,
      "PHONE_NUMBER": 1,
      "API_KEY": 1,
      "METADATA_AUTHOR": 1
    },
    "hidden_leak_indicators": [],
    "metadata_keys_found": ["Author"],
    "ai_analysis": {
      "status": "skipped",
      "model": null,
      "executive_summary": null,
      "ai_findings_count": 0,
      "recommendations": [],
      "error_message": null
    }
  },
  "error_message": null,
  "started_at": "2026-12-08T14:46:20.010000Z",
  "completed_at": "2026-12-08T14:46:20.420000Z",
  "created_at": "2026-12-08T14:46:20.005000Z"
}
```

#### Error Responses
- **`404 Not Found`** (unknown `document_id`):
```json
{
  "detail": {
    "error_code": "RESOURCE_NOT_FOUND",
    "message": "Document with id 'unknown-id' was not found.",
    "details": {
      "resource": "Document",
      "id": "unknown-id"
    }
  }
}
```
- **`422 Unprocessable Content`** (corrupt or unreadable file):
```json
{
  "detail": {
    "error_code": "DOCUMENT_PROCESSING_ERROR",
    "message": "Failed to parse PDF document: ...",
    "details": {
      "file_type": "pdf"
    }
  }
}
```

---

### 4. Get Scan Status & Summary
Retrieve the status, risk score, and aggregated summary of a scan.

- **Method:** `GET`
- **Path:** `/api/v1/scans/{scan_id}`
- **Path Parameters:**
  - `scan_id` *(string, required)*: UUID of the scan.

#### Success Response (`200 OK`)
Returns the same JSON schema as `POST /api/v1/scans`.

#### Error Response (`404 Not Found`)
```json
{
  "detail": {
    "error_code": "RESOURCE_NOT_FOUND",
    "message": "Scan with id 'missing-scan-id' was not found.",
    "details": {
      "resource": "Scan",
      "id": "missing-scan-id"
    }
  }
}
```

---

### 5. Get Scan Findings
Retrieve all detected sensitive entities, metadata leaks, and hidden-data findings for a scan.

- **Method:** `GET`
- **Path:** `/api/v1/scans/{scan_id}/findings`
- **Path Parameters:**
  - `scan_id` *(string, required)*: UUID of the scan.
- **Query Parameters (optional):**
  - `category`: Filter by `"pii"`, `"secret"`, `"metadata"`, or `"hidden_data"`.
  - `severity`: Filter by `"critical"`, `"high"`, `"medium"`, or `"low"`.

#### Success Response (`200 OK`)
```json
{
  "scan_id": "b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311",
  "document_id": "6f52c87b-4f16-4f5f-9464-4821a774bb18",
  "total": 2,
  "findings": [
    {
      "id": "9f2a15de-17b0-4aa1-b2cd-54c38e6d1100",
      "scan_id": "b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311",
      "category": "pii",
      "entity_type": "EMAIL_ADDRESS",
      "severity": "medium",
      "confidence": 1.0,
      "masked_value": "j***@example.com",
      "location": "page:1",
      "context_excerpt": "...Contact j***@example.com for details...",
      "remediation": "Mask or anonymize personal email addresses before external sharing.",
      "created_at": "2026-12-08T14:46:20.380000Z"
    },
    {
      "id": "a2b4c6d8-3e22-4f91-81a0-72b94e1f2200",
      "scan_id": "b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311",
      "category": "metadata",
      "entity_type": "METADATA_AUTHOR",
      "severity": "medium",
      "confidence": 0.95,
      "masked_value": "J*******e",
      "location": "metadata:Author",
      "context_excerpt": "Author: J*******e",
      "remediation": "Strip author identity from document properties before sharing.",
      "created_at": "2026-12-08T14:46:20.390000Z"
    }
  ]
}
```

#### Error Response (`404 Not Found`)
```json
{
  "detail": {
    "error_code": "RESOURCE_NOT_FOUND",
    "message": "Scan with id 'missing-scan-id' was not found.",
    "details": {
      "resource": "Scan",
      "id": "missing-scan-id"
    }
  }
}
```

---

### 6. Sanitize Document
Generate a sanitized copy of an uploaded document with PII/secrets redacted, metadata stripped, and hidden artifacts removed.

- **Method:** `POST`
- **Path:** `/api/v1/documents/{document_id}/sanitize`
- **Path Parameters:**
  - `document_id` *(string, required)*: UUID of the uploaded document.
- **Content-Type:** `application/json` *(body is optional; defaults are applied if omitted or `{}`)*

#### Request Body (Optional)
```json
{
  "redact_pii": true,
  "strip_metadata": true,
  "remove_hidden_data": true,
  "replacement_token": "[REDACTED]"
}
```

#### Success Response (`200 OK`)
```json
{
  "document_id": "6f52c87b-4f16-4f5f-9464-4821a774bb18",
  "original_filename": "quarterly_report.docx",
  "sanitized_filename": "quarterly_report_sanitized.docx",
  "file_type": "docx",
  "file_size": 37412,
  "redactions_applied": 3,
  "metadata_fields_removed": 2,
  "hidden_elements_removed": 1,
  "download_url": "/api/v1/documents/6f52c87b-4f16-4f5f-9464-4821a774bb18/download",
  "sanitized_at": "2026-12-08T14:47:05.112000Z",
  "message": "Document sanitized successfully."
}
```

#### Error Responses
- **`404 Not Found`** (unknown `document_id`):
```json
{
  "detail": {
    "error_code": "RESOURCE_NOT_FOUND",
    "message": "Document with id 'unknown-id' was not found.",
    "details": {
      "resource": "Document",
      "id": "unknown-id"
    }
  }
}
```
- **`422 Unprocessable Content`** (sanitization failure):
```json
{
  "detail": {
    "error_code": "DOCUMENT_PROCESSING_ERROR",
    "message": "Failed to sanitize DOCX document: ...",
    "details": {
      "document_id": "6f52c87b-4f16-4f5f-9464-4821a774bb18",
      "file_type": "docx"
    }
  }
}
```

---

### 6b. Download Sanitized Document
Download the sanitized file generated by `POST /api/v1/documents/{document_id}/sanitize`.

- **Method:** `GET`
- **Path:** `/api/v1/documents/{document_id}/download`
- **Response:** Binary file stream (`Content-Disposition: attachment; filename="<sanitized_filename>"`)
- **Error Response (`404 Not Found`):** Returned if the document does not exist or has not been sanitized yet.

---

### 6c. Delete Document & Scan History
Permanently delete the uploaded file, sanitized file, and all associated scan/finding database records.

- **Method:** `DELETE`
- **Path:** `/api/v1/documents/{document_id}`

#### Success Response (`200 OK`)
```json
{
  "document_id": "6f52c87b-4f16-4f5f-9464-4821a774bb18",
  "deleted": true,
  "message": "Document and associated scan records deleted successfully."
}
```

---

### 7. Get Scan Report
Retrieve a consolidated privacy intelligence report combining document metadata, sanitization status, scan summary, detailed findings, and prioritized remediation recommendations.

- **Method:** `GET`
- **Path:** `/api/v1/reports/{scan_id}`
- **Path Parameters:**
  - `scan_id` *(string, required)*: UUID of the scan.

#### Success Response (`200 OK`)
```json
{
  "report_id": "d8e6f4a2-7b9c-5a1e-8c3d-1f4a6b8c0d2e",
  "scan_id": "b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311",
  "generated_at": "2026-12-08T14:47:30.900000Z",
  "document": {
    "id": "6f52c87b-4f16-4f5f-9464-4821a774bb18",
    "filename": "quarterly_report.docx",
    "file_type": "docx",
    "mime_type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "file_size": 38910,
    "sha256_hash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "is_sanitized": true,
    "sanitized_filename": "quarterly_report_sanitized.docx",
    "download_url": "/api/v1/documents/6f52c87b-4f16-4f5f-9464-4821a774bb18/download"
  },
  "status": "completed",
  "risk_score": 54.0,
  "risk_level": "critical",
  "total_findings": 2,
  "summary": {
    "by_severity": {
      "critical": 0,
      "high": 0,
      "medium": 2,
      "low": 0
    },
    "by_category": {
      "pii": 1,
      "secret": 0,
      "metadata": 1,
      "hidden_data": 0
    },
    "by_entity_type": {
      "EMAIL_ADDRESS": 1,
      "METADATA_AUTHOR": 1
    },
    "hidden_leak_indicators": [],
    "metadata_keys_found": ["author"],
    "ai_analysis": {
      "status": "skipped",
      "model": null,
      "executive_summary": null,
      "ai_findings_count": 0,
      "recommendations": [],
      "error_message": null
    }
  },
  "findings": [
    {
      "id": "9f2a15de-17b0-4aa1-b2cd-54c38e6d1100",
      "scan_id": "b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311",
      "category": "pii",
      "entity_type": "EMAIL_ADDRESS",
      "severity": "medium",
      "confidence": 1.0,
      "masked_value": "j***@example.com",
      "location": "paragraph:1",
      "context_excerpt": "Contact j***@example.com for details",
      "remediation": "Mask or anonymize personal email addresses before external sharing.",
      "created_at": "2026-12-08T14:46:20.380000Z"
    }
  ],
  "recommendations": [
    "Mask or anonymize personal email addresses before external sharing.",
    "Strip author identity from document properties before sharing."
  ]
}
```

#### Error Response (`404 Not Found`)
```json
{
  "detail": {
    "error_code": "RESOURCE_NOT_FOUND",
    "message": "Scan with id 'missing-scan-id' was not found.",
    "details": {
      "resource": "Scan",
      "id": "missing-scan-id"
    }
  }
}
```
