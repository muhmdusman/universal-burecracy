"""Pydantic mirrors of the Zod schemas the pipeline reads and writes."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, HttpUrl

VerificationStatus = Literal["verified", "quote_mismatch", "bot_blocked_manual_check", "unreachable", "pending"]


class Source(BaseModel):
    id: str
    url: HttpUrl
    title: str
    publisher: str
    kind: Literal["official", "community_tip"]
    format: Literal["html", "pdf"]
    jurisdiction: str | None = None
    language: str
    mirrors: list[HttpUrl] | None = None
    notes: str | None = None


class QuoteRef(BaseModel):
    source_id: str
    quote: str
    where: str  # file path + JSON pointer of the evidence item


class QuoteFailure(BaseModel):
    quote: str
    where: str


class LedgerEntry(BaseModel):
    source_id: str
    url: str
    final_url: str | None = None
    http_status: int
    sha256: str | None
    text_sha256: str | None = None
    retrieved_at: str
    bytes: int
    content_type: str | None = None
    fetch_method: str
    verification_status: VerificationStatus
    confidence: float = Field(ge=0, le=1)
    quotes_checked: int
    quotes_verified: int
    verified_quotes: list[str] = Field(default_factory=list, description="sha256[:16] of each normalised quote found")
    failures: list[QuoteFailure] = Field(default_factory=list)


class Ledger(BaseModel):
    generated_at: str
    entries: list[LedgerEntry]
