import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DataGhostProvider } from "@/context/DataGhostContext";
import { UploadPage } from "@/pages/UploadPage";
import { setStoredGeminiKey } from "@/services/aiService";
import * as apiModule from "@/services/api";
import * as documentService from "@/services/documentService";
import * as scanService from "@/services/scanService";

describe("UploadPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
    vi.spyOn(apiModule, "checkHealth").mockResolvedValue({
      status: "ok",
      service: "DataGhost API",
      version: "1.0.0",
      environment: "development",
      database: "connected",
      nlp_engine: "presidio+spacy",
      gemini_configured: false,
      ai_byok_supported: true,
      timestamp: "2026-12-08T14:45:00Z",
    });
  });

  function renderUploadPage() {
    return render(
      <DataGhostProvider>
        <MemoryRouter>
          <UploadPage />
        </MemoryRouter>
      </DataGhostProvider>
    );
  }

  it("shows a validation error when an unsupported file type is selected", async () => {
    renderUploadPage();
    const input = screen.getByTestId("document-file-input") as HTMLInputElement;

    const badFile = new File(["plain text"], "notes.txt", {
      type: "text/plain",
    });

    fireEvent.change(input, { target: { files: [badFile] } });

    expect(
      await screen.findByTestId("file-validation-error")
    ).toHaveTextContent(/unsupported file format/i);
  });

  it("uploads a valid file, reports progress, and initiates a scan with BYOK key", async () => {
    const user = userEvent.setup();
    setStoredGeminiKey("AIzaSessionKey99");

    vi.spyOn(documentService, "uploadDocument").mockImplementation(
      async (_file, options) => {
        options?.onProgress?.({ loaded: 50, total: 100, percentage: 50 });
        options?.onProgress?.({ loaded: 100, total: 100, percentage: 100 });
        return {
          id: "doc-999",
          filename: "secret_report.pdf",
          file_type: "pdf",
          mime_type: "application/pdf",
          file_size: 1024,
          sha256_hash: "abc123",
          created_at: "2026-12-08T12:00:00Z",
          message: "Document uploaded successfully.",
        };
      }
    );

    vi.spyOn(scanService, "createScan").mockResolvedValue({
      id: "scan-999",
      document_id: "doc-999",
      filename: "secret_report.pdf",
      file_type: "pdf",
      status: "completed",
      risk_score: 75,
      risk_level: "high",
      total_findings: 3,
      pii_count: 2,
      secret_count: 1,
      metadata_leak_count: 0,
      hidden_data_count: 0,
      summary: {
        by_severity: { critical: 0, high: 2, medium: 1, low: 0 },
        by_category: { pii: 2, secret: 1, metadata: 0, hidden_data: 0 },
        by_entity_type: { EMAIL_ADDRESS: 2, API_KEY: 1 },
        hidden_leak_indicators: [],
        metadata_keys_found: [],
      },
      error_message: null,
      started_at: "2026-12-08T12:00:04Z",
      completed_at: "2026-12-08T12:00:05Z",
      created_at: "2026-12-08T12:00:04Z",
    });

    renderUploadPage();

    const input = screen.getByTestId("document-file-input") as HTMLInputElement;
    const pdfFile = new File(["%PDF-1.4 content"], "secret_report.pdf", {
      type: "application/pdf",
    });

    fireEvent.change(input, { target: { files: [pdfFile] } });
    expect(await screen.findByText("secret_report.pdf")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /upload & start scan/i })
    );

    await waitFor(() => {
      expect(screen.getByTestId("upload-success-alert")).toHaveTextContent(
        /secret_report\.pdf/i
      );
    });
    expect(documentService.uploadDocument).toHaveBeenCalledTimes(1);
    expect(scanService.createScan).toHaveBeenCalledWith(
      {
        document_id: "doc-999",
        include_metadata: true,
        include_hidden_data: true,
        use_gemini: true,
      },
      "AIzaSessionKey99"
    );
  });

  it("displays structured backend error_code and message when upload fails (415)", async () => {
    const user = userEvent.setup();

    vi.spyOn(documentService, "uploadDocument").mockRejectedValue(
      new apiModule.ApiClientError("File type 'png' rejected by server.", {
        status: 415,
        errorCode: "UNSUPPORTED_FILE_TYPE",
        details: { received_extension: "png" },
      })
    );

    renderUploadPage();

    const input = screen.getByTestId("document-file-input") as HTMLInputElement;
    const pngFile = new File(["pngdata"], "image.png", {
      type: "image/png",
    });
    fireEvent.change(input, { target: { files: [pngFile] } });

    await user.click(
      screen.getByRole("button", { name: /upload & start scan/i })
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/UNSUPPORTED_FILE_TYPE/i);
    expect(alert).toHaveTextContent(/File type 'png' rejected by server\./i);
  });
});
