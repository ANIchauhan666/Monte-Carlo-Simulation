"""Environment-driven application configuration."""

from dataclasses import dataclass, field
import os
from pathlib import Path
import sys

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))


def _parse_origins(raw: str) -> list[str]:
    return [item.strip() for item in raw.split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    app_name: str = "QuantLab — Monte Carlo Option Pricing Terminal"
    engine_version: str = "1.0.0"
    cors_origins: list[str] = field(
        default_factory=lambda: _parse_origins(
            os.getenv("QUANTLAB_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
        )
    )
    database_url: str = os.getenv("QUANTLAB_DATABASE_URL", "sqlite:///./quantlab.db")
    max_pairs: int = int(os.getenv("QUANTLAB_MAX_PAIRS", "50000"))
    max_nstrikes: int = int(os.getenv("QUANTLAB_MAX_NSTRIKES", "25"))
    max_expiries: int = int(os.getenv("QUANTLAB_MAX_EXPIRIES", "6"))
    request_timeout_s: float = float(os.getenv("QUANTLAB_REQUEST_TIMEOUT_S", "30.0"))
    log_level: str = os.getenv("QUANTLAB_LOG_LEVEL", "INFO")


settings = Settings()
