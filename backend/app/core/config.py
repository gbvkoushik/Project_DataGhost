"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for the DataGhost backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    APP_NAME: str = "DataGhost API"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = False
    API_V1_PREFIX: str = "/api/v1"

    # Production uses PostgreSQL via .env; local fallback uses SQLite so startup succeeds out-of-the-box.
    DATABASE_URL: str = "sqlite:///./dataghost.db"

    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    CORS_ORIGIN_REGEX: str | None = None

    UPLOAD_DIR: str = "./storage/uploads"
    SANITIZED_DIR: str = "./storage/sanitized"
    MAX_FILE_SIZE_MB: int = 25
    FILE_RETENTION_HOURS: int = 24

    SPACY_MODEL: str = "en_core_web_sm"

    GEMINI_API_KEY: str | None = None
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: object) -> List[str]:
        if isinstance(value, str):
            stripped = value.strip()
            if stripped.startswith("["):
                import json

                return [str(item).strip() for item in json.loads(stripped)]
            return [item.strip() for item in stripped.split(",") if item.strip()]
        if isinstance(value, list):
            return [str(item).strip() for item in value]
        return ["http://localhost:5173"]

    @property
    def max_file_size_bytes(self) -> int:
        return self.MAX_FILE_SIZE_MB * 1024 * 1024

    @property
    def upload_path(self) -> Path:
        return Path(self.UPLOAD_DIR)

    @property
    def sanitized_path(self) -> Path:
        return Path(self.SANITIZED_DIR)


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
