"""Finding Pydantic schemas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class FindingItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    scan_id: str
    category: str = Field(..., examples=["pii"])
    entity_type: str = Field(..., examples=["EMAIL_ADDRESS"])
    severity: str = Field(..., examples=["medium"])
    confidence: float = Field(..., ge=0.0, le=1.0)
    masked_value: str = Field(..., examples=["j***@example.com"])
    location: str = Field(..., examples=["page:1"])
    context_excerpt: str | None = None
    remediation: str
    created_at: datetime


class ScanFindingsResponse(BaseModel):
    scan_id: str
    document_id: str
    total: int
    findings: list[FindingItem]
