"""Typed application errors that map to safe, user-facing API responses."""

from __future__ import annotations


class AppError(Exception):
    """An error that is safe to show to the user (no secrets, no stack traces)."""

    def __init__(self, code: str, message: str, status_code: int = 400, details: dict | None = None):
        super().__init__(code, message, status_code, details)  # args allow copy/pickle
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or {}

    def __str__(self) -> str:
        return self.message


def invalid_file_type(filename: str | None = None) -> AppError:
    return AppError(
        "INVALID_FILE_TYPE",
        "Unsupported file type. Please upload a JPG, PNG or WEBP image.",
        415,
        {"filename": filename} if filename else None,
    )


def file_too_large(limit_mb: int, filename: str | None = None) -> AppError:
    return AppError(
        "FILE_TOO_LARGE",
        f"This image is larger than {limit_mb} MB. Please upload a smaller file.",
        413,
        {"filename": filename} if filename else None,
    )


def corrupt_image(filename: str | None = None) -> AppError:
    return AppError(
        "CORRUPT_IMAGE",
        "We couldn't read this image. The file may be corrupted or not a real image.",
        422,
        {"filename": filename} if filename else None,
    )


class ProviderError(AppError):
    """Raised by vision providers. Messages must already be safe to display."""
