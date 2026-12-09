"""Scan report assembly service."""

from datetime import datetime, timezone
import uuid

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.models.scan import Scan
from app.schemas.finding import FindingItem
from app.schemas.report import ReportDocumentInfo, ScanReportResponse
from app.schemas.scan import ScanSummary


class ReportService:
    """Builds structured privacy intelligence reports from completed scans."""

    def build_report(self, db: Session, scan_id: str) -> ScanReportResponse:
        scan = db.get(Scan, scan_id)
        if scan is None:
            raise NotFoundError("Scan", scan_id)

        document = scan.document
        summary_data = scan.summary or {}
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
        )

        findings = [FindingItem.model_validate(item) for item in scan.findings]

        recommendations: list[str] = []
        seen_recs: set[str] = set()
        for item in scan.findings:
            if item.remediation not in seen_recs:
                seen_recs.add(item.remediation)
                recommendations.append(item.remediation)

        if not recommendations:
            recommendations.append(
                "No sensitive data or hidden leakage indicators were detected. Standard review applies."
            )

        return ScanReportResponse(
            report_id=str(uuid.uuid5(uuid.NAMESPACE_DNS, f"dataghost-report-{scan.id}")),
            scan_id=scan.id,
            generated_at=datetime.now(timezone.utc),
            document=ReportDocumentInfo(
                id=document.id,
                filename=document.filename,
                file_type=document.file_type,
                mime_type=document.mime_type,
                file_size=document.file_size,
                sha256_hash=document.sha256_hash,
                is_sanitized=bool(document.sanitized_path),
                sanitized_filename=document.sanitized_filename,
            ),
            status=scan.status,
            risk_score=scan.risk_score,
            risk_level=scan.risk_level,
            total_findings=scan.total_findings,
            summary=summary,
            findings=findings,
            recommendations=recommendations,
        )
