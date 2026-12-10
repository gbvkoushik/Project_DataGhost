import axios, { AxiosError, AxiosInstance } from "axios";
import type { ApiErrorDetailObject, HealthResponse } from "@/types/api";

const DEFAULT_API_BASE_URL = "http://localhost:8000";

function normalizeBaseUrl(rawUrl?: string): string {
  const trimmed = (rawUrl ?? "").trim();
  const base = trimmed || DEFAULT_API_BASE_URL;
  return base.replace(/\/+$/, "").replace(/\/api\/v1$/i, "");
}

export const API_BASE_URL: string = normalizeBaseUrl(
  import.meta.env.VITE_API_BASE_URL
);

export function resolveApiUrl(pathOrUrl?: string | null): string | undefined {
  if (!pathOrUrl) return undefined;
  if (/^https?:\/\//i.test(pathOrUrl) || pathOrUrl.startsWith("blob:")) {
    return pathOrUrl;
  }
  const normalizedPath = pathOrUrl.startsWith("/")
    ? pathOrUrl
    : `/${pathOrUrl}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export class ApiClientError extends Error {
  status?: number;
  errorCode?: string;
  details?: Record<string, unknown> | unknown;
  isNetworkError: boolean;
  isEmptyResponse: boolean;

  constructor(
    message: string,
    options?: {
      status?: number;
      errorCode?: string;
      details?: Record<string, unknown> | unknown;
      isNetworkError?: boolean;
      isEmptyResponse?: boolean;
    }
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = options?.status;
    this.errorCode = options?.errorCode;
    this.details = options?.details;
    this.isNetworkError = options?.isNetworkError ?? false;
    this.isEmptyResponse = options?.isEmptyResponse ?? false;
  }
}

interface FastApiValidationItem {
  loc?: Array<string | number>;
  msg?: string;
  type?: string;
}

function isApiErrorDetailObject(value: unknown): value is ApiErrorDetailObject {
  return (
    typeof value === "object" &&
    value !== null &&
    ("error_code" in value || "message" in value)
  );
}

function parseErrorPayload(
  data: unknown,
  fallbackStatus?: number
): {
  message: string;
  errorCode?: string;
  details?: Record<string, unknown> | unknown;
} {
  if (!data) {
    return {
      message: fallbackStatus
        ? `Request failed with HTTP status ${fallbackStatus}.`
        : "An unexpected server error occurred.",
    };
  }

  if (typeof data === "string") {
    return {
      message:
        data.trim() ||
        `Request failed with HTTP status ${fallbackStatus ?? "unknown"}.`,
    };
  }

  if (typeof data === "object") {
    const record = data as Record<string, unknown>;

    // Standard DataGhost error envelope: { detail: { error_code, message, details } }
    if (isApiErrorDetailObject(record.detail)) {
      return {
        errorCode:
          typeof record.detail.error_code === "string"
            ? record.detail.error_code
            : undefined,
        message:
          typeof record.detail.message === "string" &&
          record.detail.message.trim()
            ? record.detail.message
            : `Request failed with HTTP status ${fallbackStatus ?? "unknown"}.`,
        details: record.detail.details,
      };
    }

    // FastAPI HTTP 422 schema validation errors: { detail: [...] }
    if (Array.isArray(record.detail) && record.detail.length > 0) {
      const messages = (record.detail as FastApiValidationItem[])
        .map((item) => {
          const field = item.loc?.slice(1).join(".");
          return field && item.msg ? `${field}: ${item.msg}` : item.msg;
        })
        .filter(Boolean);
      if (messages.length > 0) {
        return {
          errorCode: "SCHEMA_VALIDATION_ERROR",
          message: messages.join("; "),
          details: record.detail,
        };
      }
    }

    if (typeof record.detail === "string" && record.detail.trim()) {
      return { message: record.detail };
    }

    if (typeof record.message === "string" && record.message.trim()) {
      return { message: record.message };
    }
  }

  return {
    message: fallbackStatus
      ? `Request failed with HTTP status ${fallbackStatus}.`
      : "An unexpected API error occurred.",
  };
}

export function normalizeApiError(error: unknown): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError;

    if (!axiosErr.response) {
      const isTimeout =
        axiosErr.code === "ECONNABORTED" ||
        axiosErr.message.toLowerCase().includes("timeout");
      return new ApiClientError(
        isTimeout
          ? "The request timed out while waiting for the DataGhost backend."
          : `Unable to connect to the DataGhost backend (${API_BASE_URL}). Verify the server is running and CORS is enabled.`,
        {
          errorCode: axiosErr.code || "NETWORK_ERROR",
          isNetworkError: true,
          details: { rawMessage: axiosErr.message },
        }
      );
    }

    const { status, data } = axiosErr.response;
    const parsed = parseErrorPayload(data, status);
    return new ApiClientError(parsed.message, {
      status,
      errorCode: parsed.errorCode,
      details: parsed.details,
      isNetworkError: false,
    });
  }

  if (error instanceof Error) {
    return new ApiClientError(error.message);
  }

  return new ApiClientError(
    "An unknown error occurred while communicating with the DataGhost API."
  );
}

export function assertNonEmptyResponse<T>(
  data: T | null | undefined,
  context: string
): T {
  if (data === null || data === undefined || data === "") {
    throw new ApiClientError(
      `The server returned an empty response for ${context}.`,
      {
        errorCode: "EMPTY_RESPONSE",
        isEmptyResponse: true,
      }
    );
  }
  return data;
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 90000,
  headers: {
    Accept: "application/json",
  },
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(normalizeApiError(error))
);

export async function checkHealth(): Promise<HealthResponse> {
  const response = await apiClient.get<HealthResponse>("/api/v1/health");
  return assertNonEmptyResponse(response.data, "health check");
}
