"""Health check endpoint."""

from datetime import datetime, timezone
import uuid

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.schemas.health import HealthResponse
from app.services.privacy_detector import get_privacy_detector

router = APIRouter(tags=["Health"])
SERVER_BOOT_ID = str(uuid.uuid4())


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Check backend availability",
    description="Verifies API responsiveness, database connectivity, and NLP engine readiness.",
)
def health_check(
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> HealthResponse:
    db_status = "connected"
    overall_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "disconnected"
        overall_status = "degraded"
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    detector = get_privacy_detector()

    return HealthResponse(
        status=overall_status,
        service=settings.APP_NAME,
        version=settings.APP_VERSION,
        environment=settings.ENVIRONMENT,
        database=db_status,
        nlp_engine=detector.nlp_mode,
        gemini_configured=bool(settings.GEMINI_API_KEY and settings.GEMINI_API_KEY.strip()),
        ai_byok_supported=True,
        boot_id=SERVER_BOOT_ID,
        timestamp=datetime.now(timezone.utc),
    )
