"""Custom domain exceptions and structured error responses."""

from fastapi import HTTPException, status


class AppError(HTTPException):
    """Base application HTTP error with consistent error code metadata."""

    def __init__(
        self,
        status_code: int,
        error_code: str,
        message: str,
        details: dict | None = None,
    ) -> None:
        self.error_code = error_code
        self.message = message
        self.details = details or {}
        super().__init__(
            status_code=status_code,
            detail={
                "error_code": error_code,
                "message": message,
                "details": self.details,
            },
        )


class NotFoundError(AppError):
    def __init__(self, resource: str, resource_id: str) -> None:
        super().__init__(
            status_code=status.HTTP_404_NOT_FOUND,
            error_code="RESOURCE_NOT_FOUND",
            message=f"{resource} with id '{resource_id}' was not found.",
            details={"resource": resource, "id": resource_id},
        )


class UnsupportedFileTypeError(AppError):
    def __init__(self, extension: str, allowed_extensions: list[str]) -> None:
        super().__init__(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            error_code="UNSUPPORTED_FILE_TYPE",
            message=f"File type '{extension or 'unknown'}' is not supported.",
            details={
                "received_extension": extension,
                "allowed_extensions": allowed_extensions,
            },
        )


class FileTooLargeError(AppError):
    def __init__(self, size_bytes: int, max_size_bytes: int) -> None:
        super().__init__(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            error_code="FILE_TOO_LARGE",
            message=f"Uploaded file exceeds maximum allowed size of {max_size_bytes // (1024 * 1024)} MB.",
            details={
                "size_bytes": size_bytes,
                "max_size_bytes": max_size_bytes,
            },
        )


class ValidationAppError(AppError):
    def __init__(self, message: str, details: dict | None = None) -> None:
        super().__init__(
            status_code=status.HTTP_400_BAD_REQUEST,
            error_code="VALIDATION_ERROR",
            message=message,
            details=details,
        )


class ProcessingError(AppError):
    def __init__(self, message: str, details: dict | None = None) -> None:
        super().__init__(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            error_code="DOCUMENT_PROCESSING_ERROR",
            message=message,
            details=details,
        )
