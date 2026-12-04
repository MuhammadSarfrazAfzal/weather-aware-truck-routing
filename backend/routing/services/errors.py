class ServiceError(Exception):
    """A user-facing failure (bad input or an upstream API problem)."""

    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message = message
        self.status = status
