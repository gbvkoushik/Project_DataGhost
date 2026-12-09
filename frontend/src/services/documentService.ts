import {
  apiClient,
  ApiClientError,
  assertNonEmptyResponse,
  resolveApiUrl,
} from "@/services/api";
import type {
  DeleteDocumentResponse,
  DocumentResponse,
  SanitizeDocumentRequest,
  SanitizeDocumentResponse,
  UploadProgressEvent,
} from "@/types/api";

export const ALLOWED_DOCUMENT_EXTENSIONS = [
  ".pdf",
  ".docx",
  ".xlsx",
  ".pptx",
  ".jpg",
  ".jpeg",
  ".png",
] as const;

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "image/jpeg",
  "image/png",
] as const;

export const MAX_DOCUMENT_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export function validateDocumentFile(file: File): string | null {
  if (!file || !file.name) {
    return "No file selected.";
  }

  const lowerName = file.name.toLowerCase();
  const hasAllowedExtension = ALLOWED_DOCUMENT_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext)
  );
  const hasAllowedMime =
    Boolean(file.type) &&
    ALLOWED_DOCUMENT_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number]
    );

  if (!hasAllowedExtension) {
    return `Unsupported file format "${file.name}". Supported formats: PDF, DOCX, XLSX, PPTX, JPG, PNG.`;
  }

  if (
    file.type &&
    !hasAllowedMime &&
    !lowerName.endsWith(".jpg") &&
    !lowerName.endsWith(".jpeg")
  ) {
    return `Unsupported MIME type "${file.type}" for "${file.name}". Supported formats: PDF, DOCX, XLSX, PPTX, JPG, PNG.`;
  }

  if (file.size === 0) {
    return `Uploaded file "${file.name}" is empty (0 bytes).`;
  }

  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    return `File "${file.name}" exceeds the maximum allowed size of 25 MB.`;
  }

  return null;
}

export interface UploadDocumentOptions {
  onProgress?: (progress: UploadProgressEvent) => void;
  signal?: AbortSignal;
}

export async function uploadDocument(
  file: File,
  options?: UploadDocumentOptions
): Promise<DocumentResponse> {
  const validationError = validateDocumentFile(file);
  if (validationError) {
    throw new ApiClientError(validationError, {
      status: 400,
      errorCode: "CLIENT_VALIDATION_ERROR",
    });
  }

  const formData = new FormData();
  formData.append("file", file);

  const response = await apiClient.post<DocumentResponse>(
    "/api/v1/documents",
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      signal: options?.signal,
      onUploadProgress: (event) => {
        if (!options?.onProgress) return;
        const total = event.total ?? file.size;
        const percentage =
          total > 0
            ? Math.min(100, Math.round((event.loaded * 100) / total))
            : 0;
        options.onProgress({
          loaded: event.loaded,
          total,
          percentage,
        });
      },
    }
  );

  const data = assertNonEmptyResponse(response.data, "document upload");
  if (!data.id) {
    throw new ApiClientError(
      "Document upload response did not include an id field.",
      { errorCode: "INVALID_RESPONSE_SHAPE" }
    );
  }
  return data;
}

export async function sanitizeDocument(
  documentId: string,
  payload: SanitizeDocumentRequest = {
    redact_pii: true,
    strip_metadata: true,
    remove_hidden_data: true,
    replacement_token: "[REDACTED]",
  }
): Promise<SanitizeDocumentResponse> {
  if (!documentId.trim()) {
    throw new ApiClientError(
      "A valid document_id is required for sanitization.",
      {
        errorCode: "CLIENT_VALIDATION_ERROR",
      }
    );
  }

  const response = await apiClient.post<SanitizeDocumentResponse>(
    `/api/v1/documents/${encodeURIComponent(documentId)}/sanitize`,
    payload
  );

  return assertNonEmptyResponse(response.data, "document sanitization");
}

export function getSanitizedDownloadUrl(
  documentId: string,
  downloadPath?: string | null
): string {
  const fallbackPath = `/api/v1/documents/${encodeURIComponent(documentId)}/download`;
  return (
    resolveApiUrl(downloadPath || fallbackPath) ??
    resolveApiUrl(fallbackPath)!
  );
}

export async function deleteDocument(
  documentId: string
): Promise<DeleteDocumentResponse> {
  if (!documentId.trim()) {
    throw new ApiClientError("A valid document_id is required for deletion.", {
      errorCode: "CLIENT_VALIDATION_ERROR",
    });
  }

  const response = await apiClient.delete<DeleteDocumentResponse>(
    `/api/v1/documents/${encodeURIComponent(documentId)}`
  );

  return assertNonEmptyResponse(response.data, "document deletion");
}
