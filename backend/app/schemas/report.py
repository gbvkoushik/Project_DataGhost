"""Scan report Pydantic schemas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.schemas.finding import FindingItem
from app.schemas.scan import ScanSummary


class ReportDocumentInfo(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    filename: str
    file_type: str
    mime_type: str
    file_size: int
    sha256_hash: str
    is_sanitized: bool
    sanitized_filename: str | None = None
    download_url: str | None = None


class ScanReportResponse(BaseModel):
    report_id: str
    scan_id: str
    generated_at: datetime
    document: ReportDocumentInfo
    status: str
    risk_score: float
    risk_level: str
    total_findings: int
    summary: ScanSummary
    findings: list[FindingItem]
    recommendations: list[str]
