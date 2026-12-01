"""Abstract Mail Provider contract + delivery result/exception types."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Protocol


@dataclass
class EmailMessage:
    to_email: str
    to_name: str
    subject: str
    html_body: str
    text_body: str = ""
    unsubscribe_url: str | None = None
    headers: dict[str, str] = field(default_factory=dict)
    tags: list[str] = field(default_factory=list)


@dataclass
class EmailSendResult:
    provider: str
    message_id: str


class EmailDeliveryError(RuntimeError):
    """Raised when an email provider rejects or fails delivery."""

    def __init__(self, message: str, *, is_transient: bool = True, status_code: int | None = None) -> None:
        super().__init__(message)
        self.is_transient = is_transient
        self.status_code = status_code


class EmailProvider(Protocol):
    async def send(self, msg: EmailMessage) -> EmailSendResult: ...

    async def close(self) -> None: ...
