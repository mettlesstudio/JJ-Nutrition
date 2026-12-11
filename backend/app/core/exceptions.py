from fastapi import HTTPException, status


class AppError(HTTPException):
    def __init__(self, status_code: int, code: str, message: str):
        super().__init__(
            status_code=status_code,
            detail={"code": code, "message": message},
        )


class ConflictError(AppError):
    def __init__(self, message: str = "The selected time slot is no longer available."):
        super().__init__(status.HTTP_409_CONFLICT, "SLOT_UNAVAILABLE", message)


class NotFoundError(AppError):
    def __init__(self, message: str = "Requested resource was not found."):
        super().__init__(status.HTTP_404_NOT_FOUND, "NOT_FOUND", message)


class ValidationAppError(AppError):
    def __init__(self, message: str, code: str = "VALIDATION_ERROR"):
        super().__init__(status.HTTP_400_BAD_REQUEST, code, message)


class BookingDisabledError(AppError):
    def __init__(self, message: str = "Online bookings are not currently enabled."):
        super().__init__(status.HTTP_503_SERVICE_UNAVAILABLE, "BOOKING_DISABLED", message)


class AuthError(AppError):
    def __init__(self, message: str = "Authentication required."):
        super().__init__(status.HTTP_401_UNAUTHORIZED, "UNAUTHORIZED", message)


class ForbiddenError(AppError):
    def __init__(self, message: str = "Access denied."):
        super().__init__(status.HTTP_403_FORBIDDEN, "FORBIDDEN", message)
