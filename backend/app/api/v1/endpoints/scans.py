"""Scan creation, status, and findings endpoints."""

from fastapi import APIRouter, Depends, Header, Query, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.exceptions import NotFoundError
from app.db.session import get_db
from app.models.finding import Finding
from app.models.scan import Scan
from app.schemas.common import ErrorResponse
from app.schemas.finding import FindingItem, ScanFindingsResponse
from app.schemas.scan import AiAnalysisSummary, ScanCreateRequest, ScanResponse, ScanSummary
from app.services.document_parser import DocumentParser
from app.services.gemini_analyzer import GeminiAnalyzerService
from app.services.privacy_detector import get_privacy_detector
from app.services.scan_service import ScanService

router = APIRouter(prefix="/scans", tags=["Scans"])


def _to_scan_response(scan: Scan) -> ScanResponse:
    summary_data = scan.summary or {}
    ai_data = summary_data.get("ai_analysis") or {"status": "skipped"}
    summary = ScanSummary(
        by_severity=summary_data.get(
            "by_severity", {"critical": 0, "high": 0, "medium": 0, "low": 0}
        ),
        by_category=summary_data.get(
            "by_category", {"pii": 0, "secret": 0, "metadata": 0, "hidden_data": 0}
        ),
        by_entity_type=summary_data.get("by_entity_type", {}),
        hidden_leak_indicators=summary_data.get("hidden_leak_indicators", []),
        metadata_keys_found=summary_data.get("metadata_keys_found", []),
        ai_analysis=AiAnalysisSummary(**ai_data),
    )
    return ScanResponse(
        id=scan.id,
        document_id=scan.document_id,
        filename=scan.document.filename,
        file_type=scan.document.file_type,
        status=scan.status,
        risk_score=scan.risk_score,
        risk_level=scan.risk_level,
        total_findings=scan.total_findings,
        pii_count=scan.pii_count,
        secret_count=scan.secret_count,
        metadata_leak_count=scan.metadata_leak_count,
        hidden_data_count=scan.hidden_data_count,
        summary=summary,
        error_message=scan.error_message,
        started_at=scan.started_at,
        completed_at=scan.completed_at,
        created_at=scan.created_at,
    )


@router.post(
    "",
    response_model=ScanResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Start scanning an uploaded document",
    responses={
        404: {"model": ErrorResponse, "description": "Document not found"},
        422: {"model": ErrorResponse, "description": "Document parsing failed"},
    },
)
def create_scan(
    payload: ScanCreateRequest,
    x_gemini_api_key: str | None = Header(default=None, alias="X-Gemini-Api-Key"),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> ScanResponse:
    effective_gemini_key = (
        x_gemini_api_key or payload.gemini_api_key or settings.GEMINI_API_KEY
    )
    service = ScanService(
        parser=DocumentParser(),
        detector=get_privacy_detector(),
        gemini_analyzer=GeminiAnalyzerService(model_name=settings.GEMINI_MODEL),
    )
    scan = service.run_scan(
        db=db,
        document_id=payload.document_id,
        include_metadata=payload.include_metadata,
        include_hidden_data=payload.include_hidden_data,
        use_gemini=payload.use_gemini,
        gemini_api_key=effective_gemini_key,
    )
    return _to_scan_response(scan)


@router.get(
    "/{scan_id}",
    response_model=ScanResponse,
    summary="Retrieve scan status and summary",
    responses={
        404: {"model": ErrorResponse, "description": "Scan not found"},
    },
)
def get_scan(scan_id: str, db: Session = Depends(get_db)) -> ScanResponse:
    scan = db.get(Scan, scan_id)
    if scan is None:
        raise NotFoundError("Scan", scan_id)
    return _to_scan_response(scan)


@router.get(
    "/{scan_id}/findings",
    response_model=ScanFindingsResponse,
    summary="Retrieve detected sensitive information and findings for a scan",
    responses={
        404: {"model": ErrorResponse, "description": "Scan not found"},
    },
)
def get_scan_findings(
    scan_id: str,
    category: str | None = Query(
        default=None,
        description="Optional filter by finding category (pii, secret, metadata, hidden_data).",
    ),
    severity: str | None = Query(
        default=None,
        description="Optional filter by severity (critical, high, medium, low).",
    ),
    db: Session = Depends(get_db),
) -> ScanFindingsResponse:
    scan = db.get(Scan, scan_id)
    if scan is None:
        raise NotFoundError("Scan", scan_id)

    query = db.query(Finding).filter(Finding.scan_id == scan_id)
    if category:
        query = query.filter(Finding.category == category.lower())
    if severity:
        query = query.filter(Finding.severity == severity.lower())

    rows = query.order_by(Finding.created_at.asc()).all()
    items = [FindingItem.model_validate(row) for row in rows]

    return ScanFindingsResponse(
        scan_id=scan.id,
        document_id=scan.document_id,
        total=len(items),
        findings=items,
    )
