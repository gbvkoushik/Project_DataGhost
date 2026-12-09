"""File validation and local disk storage service."""

from dataclasses import dataclass
import hashlib
from pathlib import Path
import re
import uuid

from fastapi import UploadFile

from app.core.config import Settings
from app.core.exceptions import (
    FileTooLargeError,
    UnsupportedFileTypeError,
    ValidationAppError,
)


@dataclass(frozen=True)
class FileFormatSpec:
    canonical_type: str
    default_mime: str
    allowed_mimes: tuple[str, ...]


SUPPORTED_FORMATS: dict[str, FileFormatSpec] = {
    "pdf": FileFormatSpec(
        canonical_type="pdf",
        default_mime="application/pdf",
        allowed_mimes=("application/pdf", "application/x-pdf"),
    ),
    "docx": FileFormatSpec(
        canonical_type="docx",
        default_mime="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        allowed_mimes=(
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/zip",
            "application/octet-stream",
        ),
    ),
    "xlsx": FileFormatSpec(
        canonical_type="xlsx",
        default_mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        allowed_mimes=(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/zip",
            "application/octet-stream",
        ),
    ),
    "pptx": FileFormatSpec(
        canonical_type="pptx",
        default_mime="application/vnd.openxmlformats-officedocument.presentationml.presentation",
        allowed_mimes=(
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "application/zip",
            "application/octet-stream",
        ),
    ),
    "jpg": FileFormatSpec(
        canonical_type="jpg",
        default_mime="image/jpeg",
        allowed_mimes=("image/jpeg", "image/jpg", "image/pjpeg"),
    ),
    "jpeg": FileFormatSpec(
        canonical_type="jpg",
        default_mime="image/jpeg",
        allowed_mimes=("image/jpeg", "image/jpg", "image/pjpeg"),
    ),
    "png": FileFormatSpec(
        canonical_type="png",
        default_mime="image/png",
        allowed_mimes=("image/png",),
    ),
}

CANONICAL_EXTENSIONS = ["pdf", "docx", "xlsx", "pptx", "jpg", "png"]


@dataclass
class StoredUpload:
    document_id: str
    original_filename: str
    stored_filename: str
    file_type: str
    mime_type: str
    file_size: int
    sha256_hash: str
    storage_path: Path


def _sanitize_filename(filename: str) -> str:
    base = Path(filename).name.strip()
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned or "document"


def _validate_magic_bytes(file_type: str, content: bytes) -> None:
    if file_type == "pdf" and not content.startswith(b"%PDF"):
        raise ValidationAppError(
            "Invalid PDF file signature.",
            details={"expected_file_type": "pdf"},
        )
    if file_type in {"docx", "xlsx", "pptx"} and not content.startswith(b"PK"):
        raise ValidationAppError(
            f"Invalid {file_type.upper()} archive signature.",
            details={"expected_file_type": file_type},
        )
    if file_type == "jpg" and not content.startswith(b"\xff\xd8\xff"):
        raise ValidationAppError(
            "Invalid JPEG image signature.",
            details={"expected_file_type": "jpg"},
        )
    if file_type == "png" and not content.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValidationAppError(
            "Invalid PNG image signature.",
            details={"expected_file_type": "png"},
        )


class StorageService:
    """Handles upload validation, hashing, and disk persistence."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.settings.upload_path.mkdir(parents=True, exist_ok=True)
        self.settings.sanitized_path.mkdir(parents=True, exist_ok=True)

    async def save_upload(self, upload: UploadFile) -> StoredUpload:
        if not upload.filename:
            raise ValidationAppError("Uploaded file must include a filename.")

        safe_name = _sanitize_filename(upload.filename)
        ext = Path(safe_name).suffix.lower().lstrip(".")
        if ext not in SUPPORTED_FORMATS:
            raise UnsupportedFileTypeError(ext, CANONICAL_EXTENSIONS)

        spec = SUPPORTED_FORMATS[ext]
        content = await upload.read()
        size = len(content)

        if size == 0:
            raise ValidationAppError("Uploaded file is empty.")
        if size > self.settings.max_file_size_bytes:
            raise FileTooLargeError(size, self.settings.max_file_size_bytes)

        _validate_magic_bytes(spec.canonical_type, content)

        doc_id = str(uuid.uuid4())
        stored_filename = f"{doc_id}.{spec.canonical_type}"
        target_path = self.settings.upload_path / stored_filename
        target_path.write_bytes(content)

        sha256_hash = hashlib.sha256(content).hexdigest()
        mime_type = upload.content_type or spec.default_mime
        if mime_type == "application/octet-stream":
            mime_type = spec.default_mime

        return StoredUpload(
            document_id=doc_id,
            original_filename=safe_name,
            stored_filename=stored_filename,
            file_type=spec.canonical_type,
            mime_type=mime_type,
            file_size=size,
            sha256_hash=sha256_hash,
            storage_path=target_path,
        )
