"""Pydantic schemas for Simple Interest Borrowed Records."""

from decimal import Decimal
from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel, Field, field_validator
from app.schemas.calculation import RatePeriod


class BorrowedRecordCreate(BaseModel):
    """Payload to save a calculated borrowed record."""

    lender_name: str = Field(
        ...,
        min_length=1,
        max_length=120,
        description="Name of the person or entity borrowed from.",
        json_schema_extra={"example": "Narasimha"},
    )
    principal: Decimal = Field(
        ...,
        gt=0,
        description="Principal amount borrowed (> 0).",
        json_schema_extra={"example": "200000"},
    )
    rate: Decimal = Field(
        ...,
        ge=0,
        description="Interest rate percentage (>= 0).",
        json_schema_extra={"example": "2"},
    )
    rate_period: RatePeriod = Field(
        ...,
        description="Interest period: 'monthly' or 'annual'.",
        json_schema_extra={"example": "monthly"},
    )
    duration_months: int = Field(
        ...,
        gt=0,
        le=1200,
        description="Loan duration in months (> 0).",
        json_schema_extra={"example": 6},
    )

    @field_validator("lender_name")
    @classmethod
    def validate_lender(cls, v: str) -> str:
        trimmed = v.strip()
        if not trimmed:
            raise ValueError("Lender name cannot be empty.")
        return trimmed

    @field_validator("principal")
    @classmethod
    def validate_principal(cls, v: Decimal) -> Decimal:
        if v.is_nan() or v.is_infinite():
            raise ValueError("Principal must be a finite numeric value.")
        if v <= 0:
            raise ValueError("Principal must be greater than zero.")
        if v > Decimal("1000000000000"):
            raise ValueError("Principal exceeds maximum allowable limit.")
        return v

    @field_validator("rate")
    @classmethod
    def validate_rate(cls, v: Decimal) -> Decimal:
        if v.is_nan() or v.is_infinite():
            raise ValueError("Rate must be a finite numeric value.")
        if v < 0:
            raise ValueError("Rate cannot be negative.")
        if v > Decimal("10000"):
            raise ValueError("Rate exceeds maximum realistic percentage.")
        return v


class BorrowedRecordResponse(BaseModel):
    """Response model representing a stored borrowed loan record."""

    id: str = Field(..., description="Unique record UUID.")
    user_id: str = Field(..., description="ID of the authenticated user.")
    lender_name: str = Field(..., description="Name of the lender.")
    principal: str = Field(..., description="Principal amount formatted to 2 decimal places.")
    interest_rate: str = Field(..., description="Interest rate percentage.")
    rate_period: str = Field(..., description="Interest period ('monthly' or 'annual').")
    duration_months: int = Field(..., description="Duration in months.")
    interest_amount: str = Field(..., description="Calculated interest formatted to 2 decimal places.")
    total_repayment: str = Field(..., description="Total repayment amount formatted to 2 decimal places.")
    status: str = Field(..., description="Loan status: 'active' or 'repaid'.")
    repaid_at: Optional[str] = Field(None, description="ISO timestamp when fully repaid, if applicable.")
    created_at: str = Field(..., description="ISO timestamp of record creation.")


class BorrowedRecordsSummary(BaseModel):
    """Aggregate response containing summary statistics and records list."""

    total_outstanding: str = Field(
        ...,
        description="Sum of total_repayment for active records only.",
    )
    total_principal: Optional[str] = Field(
        None,
        description="Sum of principal for active records.",
    )
    total_interest: Optional[str] = Field(
        None,
        description="Sum of interest_amount for active records.",
    )
    active_count: int = Field(..., description="Count of currently active loans.")
    repaid_count: int = Field(..., description="Count of fully repaid loans.")
    records: List[BorrowedRecordResponse] = Field(
        default_factory=list,
        description="List of borrowed records ordered from newest to oldest.",
    )
