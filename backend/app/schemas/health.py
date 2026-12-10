"""Health check Pydantic schema."""

from datetime import datetime

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str = Field(..., examples=["ok"])
    service: str = Field(..., examples=["DataGhost API"])
    version: str = Field(..., examples=["1.0.0"])
    environment: str = Field(..., examples=["development"])
    database: str = Field(..., examples=["connected"])
    nlp_engine: str = Field(..., examples=["presidio+spacy"])
    gemini_configured: bool = Field(
        default=False,
        description="Whether a server-side default GEMINI_API_KEY is configured.",
    )
    ai_byok_supported: bool = Field(
        default=True,
        description="Whether callers can supply their own key via X-Gemini-Api-Key header.",
    )
    boot_id: str = Field(
        default="",
        description="Unique identifier generated per backend server start.",
    )
    timestamp: datetime
