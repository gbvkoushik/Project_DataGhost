"""API v1 router aggregator."""

from fastapi import APIRouter

from app.api.v1.endpoints import ai, documents, health, reports, scans

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(ai.router)
api_router.include_router(documents.router)
api_router.include_router(scans.router)
api_router.include_router(reports.router)
