import {
  apiClient,
  ApiClientError,
  assertNonEmptyResponse,
} from "@/services/api";
import type {
  CreateScanRequest,
  FindingsQueryParams,
  ScanFindingsResponse,
  ScanReportResponse,
  ScanResponse,
} from "@/types/api";

export async function createScan(
  payload: CreateScanRequest,
  geminiApiKey?: string | null
): Promise<ScanResponse> {
  if (!payload.document_id.trim()) {
    throw new ApiClientError("A document_id is required to start a scan.", {
      errorCode: "CLIENT_VALIDATION_ERROR",
    });
  }

  const headers: Record<string, string> = {};
  if (geminiApiKey?.trim()) {
    headers["X-Gemini-Api-Key"] = geminiApiKey.trim();
  }

  const response = await apiClient.post<ScanResponse>(
    "/api/v1/scans",
    payload,
    { headers }
  );
  const data = assertNonEmptyResponse(response.data, "create scan");
  if (!data.id) {
    throw new ApiClientError("Scan response is missing id.", {
      errorCode: "INVALID_RESPONSE_SHAPE",
    });
  }
  return data;
}

export async function getScan(scanId: string): Promise<ScanResponse> {
  if (!scanId.trim()) {
    throw new ApiClientError("A valid scan_id is required.", {
      errorCode: "CLIENT_VALIDATION_ERROR",
    });
  }

  const response = await apiClient.get<ScanResponse>(
    `/api/v1/scans/${encodeURIComponent(scanId)}`
  );
  const data = assertNonEmptyResponse(response.data, "scan status");
  if (!data.id) {
    throw new ApiClientError("Scan response is missing id.", {
      errorCode: "INVALID_RESPONSE_SHAPE",
    });
  }
  return data;
}

export async function getScanFindings(
  scanId: string,
  params?: FindingsQueryParams
): Promise<ScanFindingsResponse> {
  if (!scanId.trim()) {
    throw new ApiClientError("A valid scan_id is required to fetch findings.", {
      errorCode: "CLIENT_VALIDATION_ERROR",
    });
  }

  const queryParams: Record<string, string> = {};
  if (params?.category) queryParams.category = params.category;
  if (params?.severity) queryParams.severity = params.severity;

  const response = await apiClient.get<ScanFindingsResponse>(
    `/api/v1/scans/${encodeURIComponent(scanId)}/findings`,
    { params: queryParams }
  );

  const data = assertNonEmptyResponse(response.data, "scan findings");
  if (!Array.isArray(data.findings)) {
    throw new ApiClientError(
      "Unexpected findings response format: missing findings array.",
      { errorCode: "INVALID_RESPONSE_SHAPE" }
    );
  }
  return data;
}

export async function getScanReport(
  scanId: string
): Promise<ScanReportResponse> {
  if (!scanId.trim()) {
    throw new ApiClientError("A valid scan_id is required to fetch the report.", {
      errorCode: "CLIENT_VALIDATION_ERROR",
    });
  }

  const response = await apiClient.get<ScanReportResponse>(
    `/api/v1/reports/${encodeURIComponent(scanId)}`
  );

  return assertNonEmptyResponse(response.data, "scan report");
}
