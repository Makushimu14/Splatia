class DomainError(Exception):
    """Base class for domain errors."""


class NotFoundError(DomainError):
    """A requested entity does not exist."""


class ConflictError(DomainError):
    """The operation conflicts with the current state."""


class ValidationError(DomainError):
    """A value violates a domain rule."""
