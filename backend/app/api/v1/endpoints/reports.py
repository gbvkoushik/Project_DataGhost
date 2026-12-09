"""Scan report endpoint."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.common import ErrorResponse
from app.schemas.report import ScanReportResponse
from app.services.report_service import ReportService

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get(
    "/{scan_id}",
    response_model=ScanReportResponse,
    summary="Retrieve a complete privacy intelligence report for a scan",
    responses={
        404: {"model": ErrorResponse, "description": "Scan not found"},
    },
)
def get_scan_report(scan_id: str, db: Session = Depends(get_db)) -> ScanReportResponse:
    service = ReportService()
    return service.build_report(db=db, scan_id=scan_id)
