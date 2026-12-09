"""Document upload and sanitization Pydantic schemas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class DocumentUploadResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str = Field(..., examples=["6f52c87b-4f16-4f5f-9464-4821a774bb18"])
    filename: str = Field(..., examples=["quarterly_report.pdf"])
    file_type: str = Field(..., examples=["pdf"])
    mime_type: str = Field(..., examples=["application/pdf"])
    file_size: int = Field(..., examples=[24512])
    sha256_hash: str = Field(..., examples=["e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"])
    created_at: datetime
    message: str = Field(default="Document uploaded successfully.")


class SanitizeRequest(BaseModel):
    redact_pii: bool = Field(
        default=True,
        description="Redact detected PII and secrets in extracted/editable document content.",
    )
    strip_metadata: bool = Field(
        default=True,
        description="Remove author, creator, GPS/EXIF, and document property metadata.",
    )
    remove_hidden_data: bool = Field(
        default=True,
        description="Remove hidden sheets, comments, revisions, or speaker notes.",
    )
    replacement_token: str = Field(
        default="[REDACTED]",
        min_length=1,
        max_length=50,
        description="Token used to replace sensitive entities when redacting text.",
    )


class SanitizeResponse(BaseModel):
    document_id: str
    original_filename: str
    sanitized_filename: str
    file_type: str
    file_size: int
    redactions_applied: int
    metadata_fields_removed: int
    hidden_elements_removed: int
    download_url: str
    sanitized_at: datetime
    message: str = Field(default="Document sanitized successfully.")


class DocumentDeleteResponse(BaseModel):
    document_id: str
    deleted: bool = True
    message: str = Field(default="Document and associated scan records deleted successfully.")
