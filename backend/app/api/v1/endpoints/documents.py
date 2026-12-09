"""Document upload and sanitization endpoints."""

from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Body, Depends, File, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.exceptions import NotFoundError
from app.db.session import get_db
from app.models.document import Document
from app.schemas.common import ErrorResponse
from app.schemas.document import DocumentUploadResponse, SanitizeRequest, SanitizeResponse
from app.services.privacy_detector import get_privacy_detector
from app.services.sanitization_service import SanitizationService
from app.services.storage_service import StorageService

router = APIRouter(prefix="/documents", tags=["Documents"])


@router.post(
    "",
    response_model=DocumentUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a document for privacy inspection",
    responses={
        400: {"model": ErrorResponse, "description": "Empty or malformed file"},
        413: {"model": ErrorResponse, "description": "File exceeds maximum allowed size"},
        415: {"model": ErrorResponse, "description": "Unsupported file type"},
    },
)
async def upload_document(
    file: UploadFile = File(..., description="Document file (PDF, DOCX, XLSX, PPTX, JPG, PNG)"),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> DocumentUploadResponse:
    storage = StorageService(settings)
    stored = await storage.save_upload(file)

    doc = Document(
        id=stored.document_id,
        filename=stored.original_filename,
        stored_filename=stored.stored_filename,
        file_type=stored.file_type,
        mime_type=stored.mime_type,
        file_size=stored.file_size,
        sha256_hash=stored.sha256_hash,
        storage_path=str(stored.storage_path),
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    return DocumentUploadResponse(
        id=doc.id,
        filename=doc.filename,
        file_type=doc.file_type,
        mime_type=doc.mime_type,
        file_size=doc.file_size,
        sha256_hash=doc.sha256_hash,
        created_at=doc.created_at,
        message="Document uploaded successfully.",
    )


@router.post(
    "/{document_id}/sanitize",
    response_model=SanitizeResponse,
    status_code=status.HTTP_200_OK,
    summary="Generate a sanitized copy of an uploaded document",
    responses={
        404: {"model": ErrorResponse, "description": "Document not found"},
        422: {"model": ErrorResponse, "description": "Sanitization processing error"},
    },
)
def sanitize_document(
    document_id: str,
    payload: SanitizeRequest | None = Body(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> SanitizeResponse:
    document = db.get(Document, document_id)
    if document is None:
        raise NotFoundError("Document", document_id)

    options = payload or SanitizeRequest()
    detector = get_privacy_detector()
    sanitizer = SanitizationService(settings=settings, detector=detector)

    result = sanitizer.sanitize_document(
        document_id=document.id,
        original_filename=document.filename,
        source_path=Path(document.storage_path),
        file_type=document.file_type,
        redact_pii=options.redact_pii,
        strip_metadata=options.strip_metadata,
        remove_hidden_data=options.remove_hidden_data,
        replacement_token=options.replacement_token,
    )

    document.sanitized_path = str(result.sanitized_path)
    document.sanitized_filename = result.sanitized_filename
    db.commit()
    db.refresh(document)

    return SanitizeResponse(
        document_id=document.id,
        original_filename=document.filename,
        sanitized_filename=result.sanitized_filename,
        file_type=document.file_type,
        file_size=result.file_size,
        redactions_applied=result.redactions_applied,
        metadata_fields_removed=result.metadata_fields_removed,
        hidden_elements_removed=result.hidden_elements_removed,
        sanitized_at=datetime.now(timezone.utc),
        message="Document sanitized successfully.",
    )
