"""Optional Google Gemini AI contextual privacy and visual leakage analyzer."""

from dataclasses import dataclass, field
import json
import logging
from pathlib import Path
from typing import Any

from google import genai
from google.genai import types

from app.services.document_parser import HiddenDataItem, MetadataItem, TextSegment
from app.services.privacy_detector import mask_sensitive_value

logger = logging.getLogger(__name__)

MAX_PROMPT_TEXT_CHARS = 28000
VALID_CATEGORIES = {"pii", "secret", "metadata", "hidden_data"}
VALID_SEVERITIES = {"critical", "high", "medium", "low"}


@dataclass
class GeminiContextualFinding:
    category: str
    entity_type: str
    severity: str
    confidence: float
    masked_value: str
    location: str
    context_excerpt: str
    remediation: str


@dataclass
class GeminiAnalysisResult:
    status: str  # "completed" | "skipped" | "error"
    model: str | None = None
    executive_summary: str | None = None
    findings: list[GeminiContextualFinding] = field(default_factory=list)
    recommendations: list[str] = field(default_factory=list)
    error_message: str | None = None


def _sanitize_error(exc: Exception, api_key: str) -> str:
    msg = str(exc)
    if api_key and api_key in msg:
        msg = msg.replace(api_key, "[REDACTED_KEY]")
    return msg[:240] or "Gemini analysis failed."


PREFERRED_FALLBACK_MODELS = (
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-3-flash",
    "gemini-2.5-flash-lite",
)


def _is_model_unavailable_error(exc: Exception) -> bool:
    text = str(exc).lower()
    return "404" in text or "not_found" in text or "no longer available" in text


class GeminiAnalyzerService:
    """Runs semantic privacy and image inspection using a user- or server-provided Gemini API key."""

    def __init__(self, model_name: str = "gemini-3.5-flash-lite") -> None:
        self.model_name = model_name

    def _generate_with_fallback(
        self,
        client: genai.Client,
        contents: Any,
        config: types.GenerateContentConfig,
    ) -> tuple[Any, str]:
        try:
            response = client.models.generate_content(
                model=self.model_name,
                contents=contents,
                config=config,
            )
            return response, self.model_name
        except Exception as primary_exc:
            if not _is_model_unavailable_error(primary_exc):
                raise

            candidates: list[str] = []
            try:
                for m in client.models.list():
                    name = (getattr(m, "name", "") or "").removeprefix("models/")
                    if "gemini" in name and "flash" in name and name != self.model_name:
                        candidates.append(name)
            except Exception:
                pass

            for fallback in PREFERRED_FALLBACK_MODELS:
                if fallback != self.model_name and fallback not in candidates:
                    candidates.append(fallback)

            for candidate in candidates[:5]:
                try:
                    response = client.models.generate_content(
                        model=candidate,
                        contents=contents,
                        config=config,
                    )
                    self.model_name = candidate
                    return response, candidate
                except Exception as fallback_exc:
                    if not _is_model_unavailable_error(fallback_exc):
                        raise
            raise primary_exc

    def validate_api_key(self, api_key: str) -> tuple[bool, str]:
        cleaned = api_key.strip()
        if not cleaned:
            return False, "Gemini API key cannot be empty."
        try:
            client = genai.Client(api_key=cleaned)
            _, resolved_model = self._generate_with_fallback(
                client=client,
                contents="Respond with the word OK.",
                config=types.GenerateContentConfig(max_output_tokens=5, temperature=0.0),
            )
            return True, f"Gemini API key is valid for model '{resolved_model}'."
        except Exception as exc:
            return False, f"Gemini API key validation failed: {_sanitize_error(exc, cleaned)}"

    def analyze(
        self,
        api_key: str | None,
        filename: str,
        file_type: str,
        text_segments: list[TextSegment],
        metadata_items: list[MetadataItem],
        hidden_items: list[HiddenDataItem],
        file_path: Path | None = None,
    ) -> GeminiAnalysisResult:
        if not api_key or not api_key.strip():
            return GeminiAnalysisResult(status="skipped")

        cleaned_key = api_key.strip()

        try:
            client = genai.Client(api_key=cleaned_key)
            prompt = self._build_prompt(
                filename=filename,
                file_type=file_type,
                text_segments=text_segments,
                metadata_items=metadata_items,
                hidden_items=hidden_items,
            )

            contents: list[Any] = [prompt]
            if file_type in {"jpg", "png"} and file_path and file_path.exists():
                mime = "image/jpeg" if file_type == "jpg" else "image/png"
                contents.append(
                    types.Part.from_bytes(data=file_path.read_bytes(), mime_type=mime)
                )

            response, _ = self._generate_with_fallback(
                client=client,
                contents=contents,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.1,
                ),
            )

            raw_text = (response.text or "").strip()
            parsed = json.loads(raw_text) if raw_text else {}
            return self._parse_response(parsed)
        except Exception as exc:
            logger.warning("Gemini analysis failed: %s", _sanitize_error(exc, cleaned_key))
            return GeminiAnalysisResult(
                status="error",
                model=self.model_name,
                error_message=_sanitize_error(exc, cleaned_key),
            )

    def _build_prompt(
        self,
        filename: str,
        file_type: str,
        text_segments: list[TextSegment],
        metadata_items: list[MetadataItem],
        hidden_items: list[HiddenDataItem],
    ) -> str:
        text_blocks: list[str] = []
        total_chars = 0
        for seg in text_segments:
            entry = f"[{seg.location}] {seg.text}"
            if total_chars + len(entry) > MAX_PROMPT_TEXT_CHARS:
                remaining = MAX_PROMPT_TEXT_CHARS - total_chars
                if remaining > 50:
                    text_blocks.append(entry[:remaining] + "...")
                break
            text_blocks.append(entry)
            total_chars += len(entry)

        meta_summary = [f"{m.location}: {m.key}" for m in metadata_items]
        hidden_summary = [f"{h.location}: {h.entity_type} ({h.value[:80]})" for h in hidden_items]

        return (
            "You are DataGhost AI, a document privacy intelligence and hidden data leakage analyst.\n"
            "Analyze the provided document content (and image if attached) for:\n"
            "1. Contextual sensitive disclosures missed by regex (confidential financials, medical/HR info, "
            "internal architecture/endpoints, passwords/secrets, proprietary project codenames).\n"
            "2. Visual PII or secrets in images (ID cards, screenshots, dashboards, emails, keys).\n"
            "3. Overall privacy leakage risk and concrete remediation recommendations.\n\n"
            "Return ONLY valid JSON matching this exact schema:\n"
            "{\n"
            '  "executive_summary": "2-3 sentence summary of privacy posture and key risks",\n'
            '  "contextual_findings": [\n'
            "    {\n"
            '      "category": "pii | secret | metadata | hidden_data",\n'
            '      "entity_type": "UPPER_SNAKE_CASE_NAME",\n'
            '      "severity": "critical | high | medium | low",\n'
            '      "confidence": 0.85,\n'
            '      "masked_value": "masked preview without exposing full secret",\n'
            '      "location": "segment or image region",\n'
            '      "context_excerpt": "short masked context",\n'
            '      "remediation": "specific fix action"\n'
            "    }\n"
            "  ],\n"
            '  "recommendations": ["prioritized action 1", "prioritized action 2"]\n'
            "}\n\n"
            f"Document: {filename} (type: {file_type})\n"
            f"Metadata keys detected: {meta_summary or ['none']}\n"
            f"Hidden artifacts detected: {hidden_summary or ['none']}\n"
            "Extracted text:\n"
            + ("\n".join(text_blocks) if text_blocks else "[No extractable text; inspect attached image if present]")
        )

    def _parse_response(self, payload: dict[str, Any]) -> GeminiAnalysisResult:
        exec_summary = str(payload.get("executive_summary") or "").strip() or None
        raw_findings = payload.get("contextual_findings") or []
        raw_recs = payload.get("recommendations") or []

        findings: list[GeminiContextualFinding] = []
        if isinstance(raw_findings, list):
            for item in raw_findings[:25]:
                if not isinstance(item, dict):
                    continue
                category = str(item.get("category", "pii")).lower()
                if category not in VALID_CATEGORIES:
                    category = "pii"
                severity = str(item.get("severity", "medium")).lower()
                if severity not in VALID_SEVERITIES:
                    severity = "medium"
                entity_type = (
                    str(item.get("entity_type", "AI_SENSITIVE_DISCLOSURE"))
                    .strip()
                    .upper()
                    .replace(" ", "_")
                )[:80] or "AI_SENSITIVE_DISCLOSURE"
                try:
                    conf = max(0.0, min(1.0, float(item.get("confidence", 0.8))))
                except (TypeError, ValueError):
                    conf = 0.8
                raw_masked = str(item.get("masked_value", "****")).strip() or "****"
                masked_value = (
                    raw_masked
                    if "*" in raw_masked
                    else mask_sensitive_value(raw_masked, entity_type)
                )
                location = str(item.get("location", "ai:semantic")).strip()[:250] or "ai:semantic"
                excerpt = str(item.get("context_excerpt", "")).strip()[:240]
                remediation = (
                    str(item.get("remediation", "Review and redact this sensitive disclosure."))
                    .strip()[:400]
                )

                findings.append(
                    GeminiContextualFinding(
                        category=category,
                        entity_type=entity_type,
                        severity=severity,
                        confidence=round(conf, 4),
                        masked_value=masked_value,
                        location=location,
                        context_excerpt=excerpt,
                        remediation=remediation,
                    )
                )

        recommendations = [
            str(r).strip() for r in raw_recs if isinstance(r, str) and r.strip()
        ][:10]

        return GeminiAnalysisResult(
            status="completed",
            model=self.model_name,
            executive_summary=exec_summary,
            findings=findings,
            recommendations=recommendations,
        )
