"""Typed application exceptions and safe JSON error handlers."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

logger = logging.getLogger("quantlab")


class QuantLabError(Exception):
    """Base error mapped cleanly to HTTP JSON responses without exposing stack traces."""

    def __init__(self, status_code: int, code: str, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


class InvalidRequestError(QuantLabError):
    def __init__(self, message: str):
        super().__init__(status_code=400, code="INVALID_REQUEST", message=message)


class SymbolNotFoundError(QuantLabError):
    def __init__(self, message: str):
        super().__init__(status_code=404, code="SYMBOL_NOT_FOUND", message=message)


class MarketDataError(QuantLabError):
    def __init__(self, message: str):
        super().__init__(status_code=502, code="MARKET_DATA_UNAVAILABLE", message=message)


class SimulationTimeoutError(QuantLabError):
    def __init__(self, message: str):
        super().__init__(status_code=504, code="SIMULATION_TIMEOUT", message=message)


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(QuantLabError)
    async def handle_quantlab_error(_request: Request, exc: QuantLabError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": {"code": exc.code, "message": exc.message}},
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        details = [
            {
                "field": ".".join(str(part) for part in err.get("loc", []) if part != "body"),
                "message": err.get("msg", "Invalid value"),
            }
            for err in exc.errors()
        ]
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "VALIDATION_ERROR",
                    "message": "Invalid request parameters.",
                    "details": details,
                }
            },
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled backend error: %s", exc)
        return JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "INTERNAL_ERROR",
                    "message": "An unexpected server error occurred while processing the request.",
                }
            },
        )
