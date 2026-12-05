"""Health check endpoint."""

from datetime import datetime, timezone

from fastapi import APIRouter

from backend.app.config import settings

router = APIRouter(tags=["health"])


@router.get("/health")
def health_check() -> dict:
    return {
        "status": "ok",
        "service": settings.app_name,
        "engine_version": settings.engine_version,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
