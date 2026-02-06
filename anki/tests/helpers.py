"""Shared test constants and response factories."""

import time


BASE_URL = (
    "https://flashcard-backend-staging.luiswgordon.workers.dev"
)


def make_login_response(
    email: str = "test@example.com",
    user_id: str = "user-uuid-789",
) -> dict:
    return {
        "access_token": "new-access-token",
        "refresh_token": "new-refresh-token",
        "expires_at": int(time.time()) + 3600,
        "user": {"id": user_id, "email": email},
    }


def make_refresh_response() -> dict:
    return {
        "access_token": "refreshed-access-token",
        "refresh_token": "refreshed-refresh-token",
        "expires_at": int(time.time()) + 3600,
    }


def make_error_response(
    code: str = "INTERNAL_ERROR",
    error: str = "Something went wrong",
    request_id: str = "req-test-123",
    retry_after: int = 0,
) -> dict:
    resp: dict = {
        "request_id": request_id,
        "error": error,
        "code": code,
    }
    if retry_after:
        resp["retry_after"] = retry_after
    return resp


def make_me_response(
    email: str = "test@example.com",
    user_id: str = "user-uuid-789",
) -> dict:
    return {"id": user_id, "email": email}
