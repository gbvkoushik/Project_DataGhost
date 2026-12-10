/**
 * Exact TypeScript contracts aligned with docs/api-contract.md (v1.0.0).
 */

export type FileType = "pdf" | "docx" | "xlsx" | "pptx" | "jpg" | "png";

export type ScanStatus = "pending" | "processing" | "completed" | "failed";

export type RiskLevel = "low" | "medium" | "high" | "critical";

export type FindingCategory = "pii" | "secret" | "metadata" | "hidden_data";

export type SeverityLevel = "low" | "medium" | "high" | "critical";

export interface ApiErrorDetailObject {
  error_code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface HealthResponse {
  status: "ok" | "degraded" | string;
  service: string;
  version: string;
  environment: string;
  database: "connected" | "disconnected" | string;
  nlp_engine: string;
  gemini_configured: boolean;
  ai_byok_supported: boolean;
  boot_id?: string;
  timestamp: string;
}

export interface ValidateGeminiKeyResponse {
  valid: boolean;
  model: string;
  message: string;
}

export interface DocumentResponse {
  id: string;
  filename: string;
  file_type: FileType;
  mime_type: string;
  file_size: number;
  sha256_hash: string;
  created_at: string;
  message: string;
}

export interface CreateScanRequest {
  document_id: string;
  include_metadata?: boolean;
  include_hidden_data?: boolean;
  use_gemini?: boolean;
  gemini_api_key?: string | null;
}

export interface SeverityCounts {
  critical: number;
  high: number;
  medium: number;
  low: number;
}

export interface CategoryCounts {
  pii: number;
  secret: number;
  metadata: number;
  hidden_data: number;
}

export interface AiAnalysisSummary {
  status: "completed" | "skipped" | "error" | "failed" | string;
  model: string | null;
  executive_summary: string | null;
  ai_findings_count: number;
  recommendations: string[];
  error_message: string | null;
}

export interface ScanSummaryDetails {
  by_severity: SeverityCounts;
  by_category: CategoryCounts;
  by_entity_type: Record<string, number>;
  hidden_leak_indicators: string[];
  metadata_keys_found: string[];
  ai_analysis?: AiAnalysisSummary;
}

export interface ScanResponse {
  id: string;
  document_id: string;
  filename: string;
  file_type: FileType;
  status: ScanStatus;
  risk_score: number;
  risk_level: RiskLevel;
  total_findings: number;
  pii_count: number;
  secret_count: number;
  metadata_leak_count: number;
  hidden_data_count: number;
  summary: ScanSummaryDetails;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface FindingItem {
  id: string;
  scan_id: string;
  category: FindingCategory;
  entity_type: string;
  severity: SeverityLevel;
  confidence: number;
  masked_value: string;
  location: string;
  context_excerpt: string;
  remediation: string;
  created_at: string;
}

export interface ScanFindingsResponse {
  scan_id: string;
  document_id: string;
  total: number;
  findings: FindingItem[];
}

export interface FindingsQueryParams {
  category?: FindingCategory;
  severity?: SeverityLevel;
}

export interface SanitizeDocumentRequest {
  redact_pii?: boolean;
  strip_metadata?: boolean;
  remove_hidden_data?: boolean;
  replacement_token?: string;
}

export interface SanitizeDocumentResponse {
  document_id: string;
  original_filename: string;
  sanitized_filename: string;
  file_type: FileType;
  file_size: number;
  redactions_applied: number;
  metadata_fields_removed: number;
  hidden_elements_removed: number;
  download_url: string;
  sanitized_at: string;
  message: string;
}

export interface DeleteDocumentResponse {
  document_id: string;
  deleted: boolean;
  message: string;
}

export interface ReportDocumentInfo {
  id: string;
  filename: string;
  file_type: FileType;
  mime_type: string;
  file_size: number;
  sha256_hash: string;
  is_sanitized: boolean;
  sanitized_filename: string | null;
  download_url: string | null;
}

export interface ScanReportResponse {
  report_id: string;
  scan_id: string;
  generated_at: string;
  document: ReportDocumentInfo;
  status: ScanStatus;
  risk_score: number;
  risk_level: RiskLevel;
  total_findings: number;
  summary: ScanSummaryDetails;
  findings: FindingItem[];
  recommendations: string[];
}

export interface UploadProgressEvent {
  loaded: number;
  total?: number;
  percentage: number;
}
