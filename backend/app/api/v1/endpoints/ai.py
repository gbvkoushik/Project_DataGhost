"""AI key validation endpoints for user-supplied Gemini API keys."""

from fastapi import APIRouter, Body, Depends, Header, status

from app.core.config import Settings, get_settings
from app.core.exceptions import ValidationAppError
from app.schemas.ai import GeminiKeyValidateRequest, GeminiKeyValidateResponse
from app.schemas.common import ErrorResponse
from app.services.gemini_analyzer import GeminiAnalyzerService

router = APIRouter(prefix="/ai", tags=["AI"])


@router.post(
    "/validate-key",
    response_model=GeminiKeyValidateResponse,
    status_code=status.HTTP_200_OK,
    summary="Validate a user-supplied Google Gemini API key",
    responses={
        400: {"model": ErrorResponse, "description": "Missing or invalid Gemini API key"},
    },
)
def validate_gemini_key(
    payload: GeminiKeyValidateRequest | None = Body(default=None),
    x_gemini_api_key: str | None = Header(default=None, alias="X-Gemini-Api-Key"),
    settings: Settings = Depends(get_settings),
) -> GeminiKeyValidateResponse:
    candidate_key = x_gemini_api_key or (payload.api_key if payload else None)
    if not candidate_key or not candidate_key.strip():
        raise ValidationAppError(
            "Provide a Gemini API key via the X-Gemini-Api-Key header or request body."
        )

    analyzer = GeminiAnalyzerService(model_name=settings.GEMINI_MODEL)
    is_valid, message = analyzer.validate_api_key(candidate_key)
    if not is_valid:
        raise ValidationAppError(message, details={"model": settings.GEMINI_MODEL})

    return GeminiKeyValidateResponse(
        valid=True,
        model=settings.GEMINI_MODEL,
        message=message,
    )
