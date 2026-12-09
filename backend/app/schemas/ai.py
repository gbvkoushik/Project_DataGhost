"""Gemini AI key validation Pydantic schemas."""

from pydantic import BaseModel, Field


class GeminiKeyValidateRequest(BaseModel):
    api_key: str | None = Field(
        default=None,
        description="Optional Gemini API key (can alternatively be passed in X-Gemini-Api-Key header).",
    )


class GeminiKeyValidateResponse(BaseModel):
    valid: bool
    model: str
    message: str
