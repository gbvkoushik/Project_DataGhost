"""Orchestrates document scanning, risk scoring, and persistence."""

from datetime import datetime, timezone
import math
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.models.document import Document
from app.models.finding import Finding
from app.models.scan import Scan
from app.services.document_parser import DocumentParser
from app.services.gemini_analyzer import GeminiAnalysisResult, GeminiAnalyzerService
from app.services.privacy_detector import PrivacyDetector, mask_sensitive_value

# Diminishing-returns ceiling and curve steepness per severity tier
SEVERITY_CURVES: dict[str, tuple[float, float]] = {
    "critical": (65.0, 0.85),
    "high": (30.0, 0.50),
    "medium": (22.0, 0.35),
    "low": (12.0, 0.22),
}


def compute_risk_score(findings: list[Finding]) -> tuple[float, str]:
    """Compute a calibrated 0-100 risk score and discrete risk level from scan findings."""
    if not findings:
        return 0.0, "low"

    counts = {"critical": 0, "high": 0, "medium": 0, "low": 0}
    categories: set[str] = set()
    for finding in findings:
        sev = finding.severity if finding.severity in counts else "low"
        counts[sev] += 1
        if finding.category:
            categories.add(finding.category)

    raw_score = 0.0
    for sev, count in counts.items():
        if count > 0:
            cap, rate = SEVERITY_CURVES[sev]
            raw_score += cap * (1.0 - math.exp(-rate * count))

    # Multi-vector bonus when leaks span multiple categories (pii, secret, metadata, hidden_data)
    if len(categories) > 1:
        raw_score += (len(categories) - 1) * 4.0

    score = min(100.0, round(raw_score, 1))

    if counts["critical"] > 0 or score >= 75.0:
        level = "critical"
    elif score >= 45.0:
        level = "high"
    elif score >= 15.0:
        level = "medium"
    else:
        level = "low"
    return score, level


class ScanService:
    """Executes privacy & hidden-leakage scans against uploaded documents."""

    def __init__(
        self,
        parser: DocumentParser,
        detector: PrivacyDetector,
        gemini_analyzer: GeminiAnalyzerService | None = None,
    ) -> None:
        self.parser = parser
        self.detector = detector
        self.gemini_analyzer = gemini_analyzer or GeminiAnalyzerService()

    def run_scan(
        self,
        db: Session,
        document_id: str,
        include_metadata: bool = True,
        include_hidden_data: bool = True,
        use_gemini: bool = True,
        gemini_api_key: str | None = None,
    ) -> Scan:
        document = db.get(Document, document_id)
        if document is None:
            raise NotFoundError("Document", document_id)

        now = datetime.now(timezone.utc)
        scan = Scan(
            document_id=document.id,
            status="processing",
            started_at=now,
            summary={},
        )
        db.add(scan)
        db.commit()
        db.refresh(scan)

        try:
            parsed = self.parser.parse(Path(document.storage_path), document.file_type)
            finding_rows: list[Finding] = []

            # 1. Text PII & secrets via Presidio + spaCy
            for segment in parsed.text_segments:
                detected = self.detector.analyze_text(segment.text)
                for entity in detected:
                    finding_rows.append(
                        Finding(
                            scan_id=scan.id,
                            category=entity.category,
                            entity_type=entity.entity_type,
                            severity=entity.severity,
                            confidence=entity.confidence,
                            masked_value=entity.masked_value,
                            location=segment.location,
                            context_excerpt=entity.context_excerpt,
                            remediation=entity.remediation,
                        )
                    )

            # 2. Metadata leakage checks
            metadata_keys: list[str] = []
            if include_metadata:
                for meta in parsed.metadata_items:
                    metadata_keys.append(meta.key)
                    finding_rows.append(
                        Finding(
                            scan_id=scan.id,
                            category="metadata",
                            entity_type=f"METADATA_{meta.key.upper()}",
                            severity=meta.severity,
                            confidence=0.95,
                            masked_value=mask_sensitive_value(meta.value),
                            location=meta.location,
                            context_excerpt=f"{meta.key}: {mask_sensitive_value(meta.value)}",
                            remediation=meta.remediation,
                        )
                    )

            # 3. Hidden data leakage checks
            hidden_indicators: list[str] = []
            if include_hidden_data:
                for hidden in parsed.hidden_items:
                    hidden_indicators.append(hidden.entity_type)
                    finding_rows.append(
                        Finding(
                            scan_id=scan.id,
                            category="hidden_data",
                            entity_type=hidden.entity_type,
                            severity=hidden.severity,
                            confidence=0.95,
                            masked_value=mask_sensitive_value(hidden.value),
                            location=hidden.location,
                            context_excerpt=hidden.value[:160],
                            remediation=hidden.remediation,
                        )
                    )

            # 4. Optional contextual Gemini AI analysis (BYOK or configured key)
            ai_result = GeminiAnalysisResult(status="skipped")
            if use_gemini and gemini_api_key and gemini_api_key.strip():
                ai_result = self.gemini_analyzer.analyze(
                    api_key=gemini_api_key,
                    filename=document.filename,
                    file_type=document.file_type,
                    text_segments=parsed.text_segments,
                    metadata_items=parsed.metadata_items if include_metadata else [],
                    hidden_items=parsed.hidden_items if include_hidden_data else [],
                    file_path=Path(document.storage_path),
                )
                for ai_finding in ai_result.findings:
                    finding_rows.append(
                        Finding(
                            scan_id=scan.id,
                            category=ai_finding.category,
                            entity_type=ai_finding.entity_type,
                            severity=ai_finding.severity,
                            confidence=ai_finding.confidence,
                            masked_value=ai_finding.masked_value,
                            location=ai_finding.location,
                            context_excerpt=ai_finding.context_excerpt,
                            remediation=ai_finding.remediation,
                        )
                    )

            for row in finding_rows:
                db.add(row)

            by_severity = {"critical": 0, "high": 0, "medium": 0, "low": 0}
            by_category = {"pii": 0, "secret": 0, "metadata": 0, "hidden_data": 0}
            by_entity_type: dict[str, int] = {}

            for row in finding_rows:
                by_severity[row.severity] = by_severity.get(row.severity, 0) + 1
                by_category[row.category] = by_category.get(row.category, 0) + 1
                by_entity_type[row.entity_type] = by_entity_type.get(row.entity_type, 0) + 1

            risk_score, risk_level = compute_risk_score(finding_rows)

            scan.status = "completed"
            scan.risk_score = risk_score
            scan.risk_level = risk_level
            scan.total_findings = len(finding_rows)
            scan.pii_count = by_category["pii"]
            scan.secret_count = by_category["secret"]
            scan.metadata_leak_count = by_category["metadata"]
            scan.hidden_data_count = by_category["hidden_data"]
            scan.summary = {
                "by_severity": by_severity,
                "by_category": by_category,
                "by_entity_type": by_entity_type,
                "hidden_leak_indicators": sorted(set(hidden_indicators)),
                "metadata_keys_found": sorted(set(metadata_keys)),
                "ai_analysis": {
                    "status": ai_result.status,
                    "model": ai_result.model,
                    "executive_summary": ai_result.executive_summary,
                    "ai_findings_count": len(ai_result.findings),
                    "recommendations": ai_result.recommendations,
                    "error_message": ai_result.error_message,
                },
            }
            scan.completed_at = datetime.now(timezone.utc)
            db.commit()
            db.refresh(scan)
            return scan
        except Exception as exc:
            scan.status = "failed"
            scan.error_message = str(exc)
            scan.completed_at = datetime.now(timezone.utc)
            db.commit()
            raise
