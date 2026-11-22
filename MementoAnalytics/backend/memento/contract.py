import re
from datetime import UTC, datetime
from typing import Annotated, Literal, Self

from pydantic import AfterValidator, AwareDatetime, BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints, model_validator

Identifier = Annotated[str, StringConstraints(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$")]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Reference = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Cents = Annotated[int, Field(strict=True, ge=0, le=1_000_000_000_000)]
def require_timestamp(value):
    if isinstance(value, datetime):
        return value
    if not isinstance(value, str) or not re.fullmatch(
        r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})", value
    ):
        raise ValueError("use an RFC 3339 timestamp with a timezone offset")
    return value


Instant = Annotated[AwareDatetime, BeforeValidator(require_timestamp), AfterValidator(lambda value: value.astimezone(UTC))]

Method = Literal["cash", "gcash", "maya", "bdo", "gotyme"]
Wallet = Literal["gcash", "maya", "bdo", "gotyme"]
METHODS = ("cash", "gcash", "maya", "bdo", "gotyme")


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class Record(StrictModel):
    id: Identifier
    version: Annotated[int, Field(strict=True, gt=0, le=2_147_483_647)] = 1


class Named(Record):
    name: Name


class CatalogItem(Named):
    price_centavos: Cents


class AddOnLine(StrictModel):
    addon_id: Identifier
    unit_price_centavos: Cents
    quantity: Annotated[int, Field(strict=True, gt=0, le=1000)]


class PosSession(Record):
    booth_id: Identifier
    event_id: Identifier | None = None
    employee_id: Identifier
    package_id: Identifier
    package_price_centavos: Cents
    addons: list[AddOnLine] = Field(default_factory=list, max_length=100)
    recorded_at: Instant
    status: Literal["pending", "completed", "void"]
    void_approved_by: Identifier | None = None


class Period(Record):
    starts_at: Instant
    ends_at: Instant | None = None
    status: Literal["open", "closed"]
    opening_centavos: Cents
    actual_centavos: Cents | None = None

    @model_validator(mode="after")
    def valid_period(self) -> Self:
        if self.status == "closed" and self.ends_at is None:
            raise ValueError("a closed period requires an end timestamp")
        if self.ends_at is not None and self.ends_at <= self.starts_at:
            raise ValueError("period end must follow start")
        if self.status == "open" and self.actual_centavos is not None:
            raise ValueError("an open period cannot have a confirmed closing balance")
        return self


class Shift(Period):
    booth_id: Identifier
    employee_id: Identifier


class ChannelPeriod(Period):
    method: Wallet
    balance_source: Literal["statement", "manual"] | None = None
    statement_imported: bool = False

    @model_validator(mode="after")
    def valid_balance_source(self) -> Self:
        if (self.actual_centavos is None) != (self.balance_source is None):
            raise ValueError("a confirmed closing balance requires its source")
        return self


class Transaction(Record):
    session_id: Identifier
    shift_id: Identifier
    amount_centavos: Cents
    method: Method
    reference: Reference | None = None
    occurred_at: Instant


class Payment(Transaction):
    status: Literal["settled", "pending", "failed", "void"]


class Refund(Transaction):
    payment_id: Identifier | None = None
    status: Literal["completed", "pending", "failed", "void"]


class CashAdjustment(Record):
    shift_id: Identifier
    occurred_at: Instant
    amount_centavos: Cents
    direction: Literal["added", "removed"]
    reason: Name


class WalletAdjustment(Record):
    period_id: Identifier
    occurred_at: Instant
    amount_centavos: Cents
    direction: Literal["transfer_in", "transfer_out", "fee"]
    reason: Name


class StatementRow(Record):
    period_id: Identifier
    occurred_at: Instant
    amount_centavos: Cents
    direction: Literal["credit", "debit"]
    reference: Reference


class ImportBatch(StrictModel):
    booths: list[Named] = Field(default_factory=list)
    events: list[Named] = Field(default_factory=list)
    employees: list[Named] = Field(default_factory=list)
    packages: list[CatalogItem] = Field(default_factory=list)
    addons: list[CatalogItem] = Field(default_factory=list)
    sessions: list[PosSession] = Field(default_factory=list)
    shifts: list[Shift] = Field(default_factory=list)
    channel_periods: list[ChannelPeriod] = Field(default_factory=list)
    payments: list[Payment] = Field(default_factory=list)
    refunds: list[Refund] = Field(default_factory=list)
    cash_adjustments: list[CashAdjustment] = Field(default_factory=list)
    wallet_adjustments: list[WalletAdjustment] = Field(default_factory=list)
    statement_rows: list[StatementRow] = Field(default_factory=list)


def in_period(when: datetime, period: Period) -> bool:
    return when >= period.starts_at and (period.ends_at is None or when < period.ends_at)
