"""Presidio + spaCy privacy and secret detection engine."""

from dataclasses import dataclass
from functools import lru_cache
import logging

from presidio_analyzer import AnalyzerEngine, Pattern, PatternRecognizer, RecognizerResult
from presidio_analyzer.nlp_engine import NlpEngineProvider
from presidio_anonymizer import AnonymizerEngine
from presidio_anonymizer.entities import OperatorConfig
import spacy

from app.core.config import get_settings

logger = logging.getLogger(__name__)

SECRET_ENTITY_TYPES = {
    "AWS_ACCESS_KEY",
    "API_KEY",
    "PRIVATE_KEY",
    "JWT_TOKEN",
    "DATABASE_URL",
    "BEARER_TOKEN",
    "PASSWORD_EXPOSURE",
}

PII_ENTITIES = [
    "EMAIL_ADDRESS",
    "PHONE_NUMBER",
    "PERSON",
    "US_SSN",
    "CREDIT_CARD",
    "IP_ADDRESS",
    "US_PASSPORT",
    "IBAN_CODE",
    "US_BANK_NUMBER",
    "US_ITIN",
    "US_DRIVER_LICENSE",
    "CRYPTO",
    "IN_PAN",
    "IN_AADHAAR",
    "UPI_ID",
]

ALL_TARGET_ENTITIES = PII_ENTITIES + sorted(SECRET_ENTITY_TYPES)

ENTITY_SEVERITY: dict[str, str] = {
    "PRIVATE_KEY": "critical",
    "AWS_ACCESS_KEY": "critical",
    "API_KEY": "critical",
    "DATABASE_URL": "critical",
    "BEARER_TOKEN": "critical",
    "PASSWORD_EXPOSURE": "critical",
    "US_SSN": "critical",
    "CREDIT_CARD": "critical",
    "IN_AADHAAR": "critical",
    "IN_PAN": "high",
    "US_PASSPORT": "high",
    "IBAN_CODE": "high",
    "US_BANK_NUMBER": "high",
    "US_ITIN": "high",
    "US_DRIVER_LICENSE": "high",
    "JWT_TOKEN": "high",
    "CRYPTO": "high",
    "EMAIL_ADDRESS": "medium",
    "PHONE_NUMBER": "medium",
    "UPI_ID": "medium",
    "IP_ADDRESS": "medium",
    "PERSON": "low",
}

ENTITY_REMEDIATION: dict[str, str] = {
    "PRIVATE_KEY": "Revoke and rotate the exposed private key immediately and remove it from the document.",
    "AWS_ACCESS_KEY": "Rotate the AWS access key in IAM and scrub credentials from the document.",
    "API_KEY": "Revoke the exposed API key/token and replace it with a redacted placeholder.",
    "DATABASE_URL": "Rotate database credentials and remove connection strings from shared files.",
    "BEARER_TOKEN": "Revoke the exposed Bearer authorization token and redact it before sharing.",
    "PASSWORD_EXPOSURE": "Change the exposed password immediately and remove credentials from the document.",
    "JWT_TOKEN": "Invalidate the exposed JWT/session token and redact it before sharing.",
    "US_SSN": "Redact the Social Security Number and restrict access to the original document.",
    "IN_AADHAAR": "Mask the Aadhaar number (retain only last 4 digits if required) before sharing.",
    "IN_PAN": "Redact the PAN card number before publishing or forwarding this document.",
    "UPI_ID": "Mask personal UPI handles if financial privacy is required.",
    "CREDIT_CARD": "Mask or remove payment card numbers to maintain PCI-DSS compliance.",
    "EMAIL_ADDRESS": "Mask or anonymize personal email addresses before external sharing.",
    "PHONE_NUMBER": "Redact personal phone numbers prior to distribution.",
    "PERSON": "Review person names for privacy impact and anonymize if confidentiality is required.",
    "IP_ADDRESS": "Mask internal or sensitive IP addresses to prevent infrastructure leakage.",
}


@dataclass
class DetectedEntity:
    category: str
    entity_type: str
    severity: str
    confidence: float
    start: int
    end: int
    masked_value: str
    context_excerpt: str
    remediation: str


def mask_sensitive_value(value: str, entity_type: str = "") -> str:
    """Return a safely masked representation of a sensitive string."""
    stripped = value.strip()
    if not stripped:
        return "****"
    if entity_type == "EMAIL_ADDRESS" and "@" in stripped:
        local, domain = stripped.split("@", 1)
        prefix = local[0] if local else "*"
        return f"{prefix}***@{domain}"
    if len(stripped) <= 4:
        return "*" * len(stripped)
    if len(stripped) <= 10:
        return f"{stripped[0]}{'*' * (len(stripped) - 2)}{stripped[-1]}"
    return f"{stripped[:3]}{'*' * min(12, len(stripped) - 6)}{stripped[-3:]}"


def build_masked_excerpt(text: str, start: int, end: int, masked: str, window: int = 24) -> str:
    """Extract surrounding context while keeping the detected span masked."""
    left_start = max(0, start - window)
    right_end = min(len(text), end + window)
    prefix = "..." if left_start > 0 else ""
    suffix = "..." if right_end < len(text) else ""
    before = text[left_start:start].replace("\n", " ")
    after = text[end:right_end].replace("\n", " ")
    return f"{prefix}{before}{masked}{after}{suffix}".strip()


def _register_custom_recognizers(analyzer: AnalyzerEngine) -> None:
    recognizers = [
        PatternRecognizer(
            supported_entity="AWS_ACCESS_KEY",
            patterns=[
                Pattern(
                    name="aws_access_key_id",
                    regex=r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b",
                    score=0.95,
                )
            ],
        ),
        PatternRecognizer(
            supported_entity="API_KEY",
            patterns=[
                Pattern(
                    name="openai_or_stripe_style_key",
                    regex=r"\b(?:sk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b|\bsk-[A-Za-z0-9]{20,}\b",
                    score=0.95,
                ),
                Pattern(
                    name="github_token",
                    regex=r"\bgh[pousr]_[A-Za-z0-9]{20,}\b",
                    score=0.95,
                ),
                Pattern(
                    name="google_gemini_api_key",
                    regex=r"\bAIza[0-9A-Za-z\-_]{31,45}\b",
                    score=0.95,
                ),
                Pattern(
                    name="generic_api_key_assignment",
                    regex=r"(?i)\b(?:api[_-]?key|secret[_-]?key|access[_-]?token)\s*[:=]\s*['\"]?[A-Za-z0-9_\-]{12,}['\"]?",
                    score=0.85,
                ),
            ],
        ),
        PatternRecognizer(
            supported_entity="BEARER_TOKEN",
            patterns=[
                Pattern(
                    name="http_bearer_token",
                    regex=r"(?i)\bBearer\s+[A-Za-z0-9._\-]{20,}\b",
                    score=0.9,
                )
            ],
        ),
        PatternRecognizer(
            supported_entity="PASSWORD_EXPOSURE",
            patterns=[
                Pattern(
                    name="hardcoded_password_assignment",
                    regex=r"(?i)\b(?:password|passwd|pwd|db_password|secret_token)\s*[:=]\s*['\"]?[^\s'\"]{6,}['\"]?",
                    score=0.85,
                )
            ],
        ),
        PatternRecognizer(
            supported_entity="IN_PAN",
            context=["pan", "permanent account", "income tax", "tax"],
            patterns=[
                Pattern(
                    name="indian_pan_number",
                    regex=r"\b[A-Z]{5}[0-9]{4}[A-Z]\b",
                    score=0.75,
                )
            ],
        ),
        PatternRecognizer(
            supported_entity="IN_AADHAAR",
            context=["aadhaar", "aadhar", "uidai", "uid"],
            patterns=[
                Pattern(
                    name="indian_aadhaar_spaced",
                    regex=r"\b[2-9][0-9]{3}[\s-][0-9]{4}[\s-][0-9]{4}\b",
                    score=0.7,
                )
            ],
        ),
        PatternRecognizer(
            supported_entity="UPI_ID",
            patterns=[
                Pattern(
                    name="indian_upi_handle",
                    regex=r"\b[A-Za-z0-9._-]{2,}@(?:okaxis|okicici|okhdfcbank|oksbi|ybl|ibl|axl|paytm|upi|apl|sbi|icici|hdfcbank|kotak)\b",
                    score=0.85,
                )
            ],
        ),
        PatternRecognizer(
            supported_entity="PRIVATE_KEY",
            patterns=[
                Pattern(
                    name="pem_private_key",
                    regex=r"-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----",
                    score=0.99,
                )
            ],
        ),
        PatternRecognizer(
            supported_entity="JWT_TOKEN",
            patterns=[
                Pattern(
                    name="jwt_pattern",
                    regex=r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b",
                    score=0.9,
                )
            ],
        ),
        PatternRecognizer(
            supported_entity="DATABASE_URL",
            patterns=[
                Pattern(
                    name="db_connection_string",
                    regex=r"\b(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s'\"<>]+",
                    score=0.92,
                )
            ],
        ),
    ]
    for rec in recognizers:
        analyzer.registry.add_recognizer(rec)


class PrivacyDetector:
    """Wraps Presidio Analyzer & Anonymizer with spaCy NLP and custom secret patterns."""

    def __init__(self, spacy_model: str = "en_core_web_sm") -> None:
        self.spacy_model = spacy_model
        self.nlp_mode = "presidio+spacy"
        self.analyzer = self._build_analyzer()
        self.anonymizer = AnonymizerEngine()

    def _build_analyzer(self) -> AnalyzerEngine:
        try:
            spacy.load(self.spacy_model)
            provider = NlpEngineProvider(
                nlp_configuration={
                    "nlp_engine_name": "spacy",
                    "models": [{"lang_code": "en", "model_name": self.spacy_model}],
                }
            )
            nlp_engine = provider.create_engine()
            self.nlp_mode = "presidio+spacy"
            analyzer = AnalyzerEngine(nlp_engine=nlp_engine, supported_languages=["en"])
        except Exception as exc:
            logger.warning(
                "Could not load spaCy model '%s' (%s); falling back to blank spaCy pipeline.",
                self.spacy_model,
                exc,
            )
            from presidio_analyzer.nlp_engine import SpacyNlpEngine

            blank_nlp = spacy.blank("en")
            nlp_engine = SpacyNlpEngine(models=[{"lang_code": "en", "model_name": "en"}])
            nlp_engine.nlp = {"en": blank_nlp}
            self.nlp_mode = "presidio+spacy_blank"
            analyzer = AnalyzerEngine(nlp_engine=nlp_engine, supported_languages=["en"])

        _register_custom_recognizers(analyzer)
        return analyzer

    def analyze_text(self, text: str, score_threshold: float = 0.35) -> list[DetectedEntity]:
        if not text or not text.strip():
            return []

        results: list[RecognizerResult] = self.analyzer.analyze(
            text=text,
            entities=ALL_TARGET_ENTITIES,
            language="en",
            score_threshold=score_threshold,
        )

        # Sort by start offset and higher score first to remove overlapping duplicates
        ordered = sorted(results, key=lambda r: (r.start, -r.score))
        deduped: list[RecognizerResult] = []
        last_end = -1
        for res in ordered:
            if res.start >= last_end:
                deduped.append(res)
                last_end = res.end

        findings: list[DetectedEntity] = []
        for res in deduped:
            raw_slice = text[res.start : res.end]
            category = "secret" if res.entity_type in SECRET_ENTITY_TYPES else "pii"
            severity = ENTITY_SEVERITY.get(res.entity_type, "medium")
            masked = mask_sensitive_value(raw_slice, res.entity_type)
            excerpt = build_masked_excerpt(text, res.start, res.end, masked)
            remediation = ENTITY_REMEDIATION.get(
                res.entity_type,
                f"Redact or remove exposed {res.entity_type} before sharing.",
            )
            findings.append(
                DetectedEntity(
                    category=category,
                    entity_type=res.entity_type,
                    severity=severity,
                    confidence=round(float(res.score), 4),
                    start=res.start,
                    end=res.end,
                    masked_value=masked,
                    context_excerpt=excerpt,
                    remediation=remediation,
                )
            )
        return findings

    def anonymize_text(
        self,
        text: str,
        replacement_token: str = "[REDACTED]",
        score_threshold: float = 0.35,
    ) -> tuple[str, int]:
        if not text or not text.strip():
            return text, 0

        results = self.analyzer.analyze(
            text=text,
            entities=ALL_TARGET_ENTITIES,
            language="en",
            score_threshold=score_threshold,
        )
        if not results:
            return text, 0

        # Resolve overlaps cleanly for AnonymizerEngine
        ordered = sorted(results, key=lambda r: (r.start, -r.score))
        filtered: list[RecognizerResult] = []
        last_end = -1
        for res in ordered:
            if res.start >= last_end:
                filtered.append(res)
                last_end = res.end

        anonymized = self.anonymizer.anonymize(
            text=text,
            analyzer_results=filtered,
            operators={"DEFAULT": OperatorConfig("replace", {"new_value": replacement_token})},
        )
        return anonymized.text, len(filtered)


@lru_cache
def get_privacy_detector() -> PrivacyDetector:
    """Return a singleton PrivacyDetector initialized with configured spaCy model."""
    settings = get_settings()
    return PrivacyDetector(spacy_model=settings.SPACY_MODEL)
