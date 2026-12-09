"""Scan request and response Pydantic schemas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ScanCreateRequest(BaseModel):
    document_id: str = Field(
        ...,
        min_length=1,
        description="UUID of the uploaded document to scan.",
        examples=["6f52c87b-4f16-4f5f-9464-4821a774bb18"],
    )
    include_metadata: bool = Field(
        default=True,
        description="Inspect document/EXIF metadata for hidden leakage.",
    )
    include_hidden_data: bool = Field(
        default=True,
        description="Inspect hidden sheets, comments, speaker notes, and embedded artifacts.",
    )
    use_gemini: bool = Field(
        default=True,
        description="Run contextual Gemini AI analysis when an API key is provided via X-Gemini-Api-Key header, request body, or server config.",
    )
    gemini_api_key: str | None = Field(
        default=None,
        description="Optional user-supplied Gemini API key (prefer X-Gemini-Api-Key header so keys stay out of JSON bodies).",
    )


class AiAnalysisSummary(BaseModel):
    status: str = Field(default="skipped", examples=["completed"])
    model: str | None = Field(default=None, examples=["gemini-3.5-flash-lite"])
    executive_summary: str | None = None
    ai_findings_count: int = 0
    recommendations: list[str] = Field(default_factory=list)
    error_message: str | None = None


class ScanSummary(BaseModel):
    by_severity: dict[str, int] = Field(
        default_factory=lambda: {"critical": 0, "high": 0, "medium": 0, "low": 0}
    )
    by_category: dict[str, int] = Field(
        default_factory=lambda: {
            "pii": 0,
            "secret": 0,
            "metadata": 0,
            "hidden_data": 0,
        }
    )
    by_entity_type: dict[str, int] = Field(default_factory=dict)
    hidden_leak_indicators: list[str] = Field(default_factory=list)
    metadata_keys_found: list[str] = Field(default_factory=list)
    ai_analysis: AiAnalysisSummary = Field(
        default_factory=lambda: AiAnalysisSummary(status="skipped")
    )


class ScanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    document_id: str
    filename: str
    file_type: str
    status: str = Field(..., examples=["completed"])
    risk_score: float = Field(..., ge=0.0, le=100.0)
    risk_level: str = Field(..., examples=["high"])
    total_findings: int = Field(..., ge=0)
    pii_count: int = Field(..., ge=0)
    secret_count: int = Field(..., ge=0)
    metadata_leak_count: int = Field(..., ge=0)
    hidden_data_count: int = Field(..., ge=0)
    summary: ScanSummary
    error_message: str | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None
    created_at: datetime
