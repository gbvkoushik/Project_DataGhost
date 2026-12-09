import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearStoredGeminiKey,
  getStoredGeminiKey,
  setStoredGeminiKey,
  validateGeminiKey,
} from "@/services/aiService";
import {
  apiClient,
  ApiClientError,
  assertNonEmptyResponse,
  checkHealth,
  normalizeApiError,
} from "@/services/api";
import {
  deleteDocument,
  getSanitizedDownloadUrl,
  sanitizeDocument,
  uploadDocument,
  validateDocumentFile,
} from "@/services/documentService";
import {
  createScan,
  getScan,
  getScanFindings,
  getScanReport,
} from "@/services/scanService";

describe("API Services (docs/api-contract.md v1.0.0)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
  });

  it("checks backend health via GET /api/v1/health", async () => {
    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValue({
      data: {
        status: "ok",
        service: "DataGhost API",
        version: "1.0.0",
        environment: "development",
        database: "connected",
        nlp_engine: "presidio+spacy",
        gemini_configured: false,
        ai_byok_supported: true,
        timestamp: "2026-12-08T14:45:00Z",
      },
    });

    const res = await checkHealth();
    expect(getSpy).toHaveBeenCalledWith("/api/v1/health");
    expect(res.status).toBe("ok");
    expect(res.ai_byok_supported).toBe(true);
  });

  it("validates Gemini BYOK key via POST /api/v1/ai/validate-key and manages sessionStorage", async () => {
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValue({
      data: {
        valid: true,
        model: "gemini-2.5-flash",
        message: "Gemini API key is valid for model 'gemini-2.5-flash'.",
      },
    });

    const res = await validateGeminiKey("AIzaTestKey123");
    expect(postSpy).toHaveBeenCalledWith(
      "/api/v1/ai/validate-key",
      { api_key: "AIzaTestKey123" },
      { headers: { "X-Gemini-Api-Key": "AIzaTestKey123" } }
    );
    expect(res.valid).toBe(true);

    setStoredGeminiKey("AIzaTestKey123");
    expect(getStoredGeminiKey()).toBe("AIzaTestKey123");
    clearStoredGeminiKey();
    expect(getStoredGeminiKey()).toBeNull();
  });

  it("validates supported file formats (PDF, DOCX, XLSX, PPTX, JPG, PNG) and rejects invalid/empty files", () => {
    const txtFile = new File(["plain"], "notes.txt", { type: "text/plain" });
    expect(validateDocumentFile(txtFile)).toMatch(/unsupported file format/i);

    const emptyPdf = new File([], "empty.pdf", { type: "application/pdf" });
    expect(validateDocumentFile(emptyPdf)).toMatch(/empty/i);

    const validPdf = new File(["%PDF-1.4"], "report.pdf", {
      type: "application/pdf",
    });
    expect(validateDocumentFile(validPdf)).toBeNull();

    const validPng = new File(["pngbytes"], "scan.png", { type: "image/png" });
    expect(validateDocumentFile(validPng)).toBeNull();
  });

  it("uploads document via POST /api/v1/documents with FormData and multipart/form-data", async () => {
    const postSpy = vi
      .spyOn(apiClient, "post")
      .mockImplementation(async (_url, _data, config) => {
        config?.onUploadProgress?.({
          loaded: 5,
          total: 5,
          bytes: 5,
          lengthComputable: true,
        });
        return {
          data: {
            id: "6f52c87b-4f16-4f5f-9464-4821a774bb18",
            filename: "quarterly_report.pdf",
            file_type: "pdf",
            mime_type: "application/pdf",
            file_size: 5,
            sha256_hash: "abc123",
            created_at: "2026-12-08T14:46:10Z",
            message: "Document uploaded successfully.",
          },
        };
      });

    const progressUpdates: number[] = [];
    const file = new File(["hello"], "quarterly_report.pdf", {
      type: "application/pdf",
    });
    const doc = await uploadDocument(file, {
      onProgress: (p) => progressUpdates.push(p.percentage),
    });

    expect(postSpy).toHaveBeenCalledTimes(1);
    const [url, body, config] = postSpy.mock.calls[0];
    expect(url).toBe("/api/v1/documents");
    expect(body).toBeInstanceOf(FormData);
    expect(config?.headers?.["Content-Type"]).toBe("multipart/form-data");
    expect(progressUpdates).toEqual([100]);
    expect(doc.id).toBe("6f52c87b-4f16-4f5f-9464-4821a774bb18");
  });

  it("calls scans (with X-Gemini-Api-Key), findings, sanitize, download URL, delete, and reports endpoints", async () => {
    const postSpy = vi.spyOn(apiClient, "post");
    const getSpy = vi.spyOn(apiClient, "get");
    const deleteSpy = vi.spyOn(apiClient, "delete");

    const mockScan = {
      id: "b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311",
      document_id: "doc-1",
      filename: "quarterly_report.pdf",
      file_type: "pdf",
      status: "completed",
      risk_score: 54.0,
      risk_level: "critical",
      total_findings: 2,
      pii_count: 1,
      secret_count: 1,
      metadata_leak_count: 0,
      hidden_data_count: 0,
      summary: {
        by_severity: { critical: 1, high: 0, medium: 1, low: 0 },
        by_category: { pii: 1, secret: 1, metadata: 0, hidden_data: 0 },
        by_entity_type: { EMAIL_ADDRESS: 1, API_KEY: 1 },
        hidden_leak_indicators: [],
        metadata_keys_found: [],
        ai_analysis: {
          status: "completed",
          model: "gemini-2.5-flash",
          executive_summary: "Critical API key exposure.",
          ai_findings_count: 1,
          recommendations: ["Rotate key."],
          error_message: null,
        },
      },
      error_message: null,
      started_at: "2026-12-08T14:46:20Z",
      completed_at: "2026-12-08T14:46:21Z",
      created_at: "2026-12-08T14:46:20Z",
    };

    postSpy.mockResolvedValueOnce({ data: mockScan });
    const created = await createScan(
      {
        document_id: "doc-1",
        include_metadata: true,
        include_hidden_data: true,
        use_gemini: true,
      },
      "AIzaUserKey"
    );
    expect(postSpy).toHaveBeenCalledWith(
      "/api/v1/scans",
      {
        document_id: "doc-1",
        include_metadata: true,
        include_hidden_data: true,
        use_gemini: true,
      },
      { headers: { "X-Gemini-Api-Key": "AIzaUserKey" } }
    );
    expect(created.id).toBe("b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311");

    getSpy.mockResolvedValueOnce({ data: mockScan });
    const fetched = await getScan("b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311");
    expect(getSpy).toHaveBeenCalledWith(
      "/api/v1/scans/b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311"
    );
    expect(fetched.summary.ai_analysis?.model).toBe("gemini-2.5-flash");

    getSpy.mockResolvedValueOnce({
      data: {
        scan_id: "b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311",
        document_id: "doc-1",
        total: 1,
        findings: [
          {
            id: "f-1",
            scan_id: "b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311",
            category: "pii",
            entity_type: "EMAIL_ADDRESS",
            severity: "medium",
            confidence: 1.0,
            masked_value: "j***@example.com",
            location: "page:1",
            context_excerpt: "...j***@example.com...",
            remediation: "Mask personal email.",
            created_at: "2026-12-08T14:46:20Z",
          },
        ],
      },
    });
    const findingsRes = await getScanFindings(
      "b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311",
      { category: "pii", severity: "medium" }
    );
    expect(getSpy).toHaveBeenCalledWith(
      "/api/v1/scans/b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311/findings",
      { params: { category: "pii", severity: "medium" } }
    );
    expect(findingsRes.findings).toHaveLength(1);

    postSpy.mockResolvedValueOnce({
      data: {
        document_id: "doc-1",
        original_filename: "quarterly_report.pdf",
        sanitized_filename: "quarterly_report_sanitized.pdf",
        file_type: "pdf",
        file_size: 20480,
        redactions_applied: 2,
        metadata_fields_removed: 1,
        hidden_elements_removed: 0,
        download_url: "/api/v1/documents/doc-1/download",
        sanitized_at: "2026-12-08T14:47:05Z",
        message: "Document sanitized successfully.",
      },
    });
    const sanitized = await sanitizeDocument("doc-1", {
      redact_pii: true,
      strip_metadata: true,
      remove_hidden_data: true,
      replacement_token: "[REDACTED]",
    });
    expect(postSpy).toHaveBeenCalledWith("/api/v1/documents/doc-1/sanitize", {
      redact_pii: true,
      strip_metadata: true,
      remove_hidden_data: true,
      replacement_token: "[REDACTED]",
    });
    expect(
      getSanitizedDownloadUrl("doc-1", sanitized.download_url)
    ).toMatch(/\/api\/v1\/documents\/doc-1\/download$/);

    getSpy.mockResolvedValueOnce({
      data: {
        report_id: "rep-1",
        scan_id: "b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311",
        generated_at: "2026-12-08T14:47:30Z",
        document: {
          id: "doc-1",
          filename: "quarterly_report.pdf",
          file_type: "pdf",
          mime_type: "application/pdf",
          file_size: 24512,
          sha256_hash: "abc",
          is_sanitized: true,
          sanitized_filename: "quarterly_report_sanitized.pdf",
          download_url: "/api/v1/documents/doc-1/download",
        },
        status: "completed",
        risk_score: 54.0,
        risk_level: "critical",
        total_findings: 1,
        summary: mockScan.summary,
        findings: [],
        recommendations: ["Mask personal email."],
      },
    });
    const report = await getScanReport("b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311");
    expect(getSpy).toHaveBeenCalledWith(
      "/api/v1/reports/b1f2c9b0-2a61-4d7c-9c8a-0e3e76a29311"
    );
    expect(report.recommendations).toEqual(["Mask personal email."]);

    deleteSpy.mockResolvedValueOnce({
      data: {
        document_id: "doc-1",
        deleted: true,
        message: "Document and associated scan records deleted successfully.",
      },
    });
    const deleted = await deleteDocument("doc-1");
    expect(deleteSpy).toHaveBeenCalledWith("/api/v1/documents/doc-1");
    expect(deleted.deleted).toBe(true);
  });

  it("normalizes structured detail.error_code/message/details errors and network errors", () => {
    expect(() => assertNonEmptyResponse(null, "test endpoint")).toThrow(
      ApiClientError
    );

    const networkErr = new axios.AxiosError("Network Error", "ERR_NETWORK");
    const normalizedNet = normalizeApiError(networkErr);
    expect(normalizedNet.isNetworkError).toBe(true);
    expect(normalizedNet.errorCode).toBe("ERR_NETWORK");

    const domainErr = new axios.AxiosError(
      "Unsupported Media Type",
      "ERR_BAD_REQUEST",
      undefined,
      undefined,
      {
        status: 415,
        statusText: "Unsupported Media Type",
        headers: {},
        config: {} as never,
        data: {
          detail: {
            error_code: "UNSUPPORTED_FILE_TYPE",
            message: "File type 'txt' is not supported.",
            details: { received_extension: "txt" },
          },
        },
      }
    );
    const normalizedDomain = normalizeApiError(domainErr);
    expect(normalizedDomain.status).toBe(415);
    expect(normalizedDomain.errorCode).toBe("UNSUPPORTED_FILE_TYPE");
    expect(normalizedDomain.message).toBe("File type 'txt' is not supported.");
    expect(normalizedDomain.details).toEqual({ received_extension: "txt" });
  });
});
