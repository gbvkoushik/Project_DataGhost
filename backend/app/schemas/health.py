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
    timestamp: datetime
