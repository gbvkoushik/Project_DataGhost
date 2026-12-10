"""FastAPI application entry point for DataGhost."""

from contextlib import asynccontextmanager
import time

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.db.base import Base
from app.db.session import engine
import app.models  # noqa: F401 - ensure all ORM models are registered


def _cleanup_expired_files(directory, retention_hours: int) -> None:
    if retention_hours <= 0 or not directory.exists():
        return
    cutoff = time.time() - (retention_hours * 3600)
    for item in directory.iterdir():
        if item.is_file() and item.stat().st_mtime < cutoff:
            item.unlink(missing_ok=True)


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings = get_settings()
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    settings.sanitized_path.mkdir(parents=True, exist_ok=True)
    _cleanup_expired_files(settings.upload_path, settings.FILE_RETENTION_HOURS)
    _cleanup_expired_files(settings.sanitized_path, settings.FILE_RETENTION_HOURS)
    Base.metadata.create_all(bind=engine)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description=(
            "AI-Driven Multi-Format Document Privacy Intelligence and "
            "Hidden Data Leakage Prevention System."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_origin_regex=settings.CORS_ORIGIN_REGEX,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(api_router, prefix=settings.API_V1_PREFIX)
    return app


app = create_app()
