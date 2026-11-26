"""Pydantic schemas for Compound Interest Borrowed Records."""

from decimal import Decimal
from typing import Optional, List
from pydantic import BaseModel, Field, field_validator
from app.schemas.calculation import CompoundingFrequency


class CompoundBorrowedRecordCreate(BaseModel):
    """Payload to save a calculated compound interest borrowed record."""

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
        json_schema_extra={"example": "100000"},
    )
    rate: Decimal = Field(
        ...,
        ge=0,
        description="Annual interest rate percentage (>= 0).",
        json_schema_extra={"example": "10"},
    )
    compounding_frequency: CompoundingFrequency = Field(
        ...,
        description="Compounding frequency: 'monthly', 'quarterly', 'half-yearly', or 'yearly'.",
        json_schema_extra={"example": "monthly"},
    )
    duration_months: int = Field(
        ...,
        gt=0,
        le=1200,
        description="Loan duration in months (> 0).",
        json_schema_extra={"example": 12},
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


class CompoundBorrowedRecordResponse(BaseModel):
    """Response model representing a stored compound interest borrowed loan record."""

    id: str = Field(..., description="Unique record UUID.")
    user_id: str = Field(..., description="ID of the authenticated user.")
    lender_name: str = Field(..., description="Name of the lender.")
    principal: str = Field(..., description="Principal amount formatted to 2 decimal places.")
    interest_rate: str = Field(..., description="Interest rate percentage.")
    compounding_frequency: str = Field(..., description="Compounding frequency ('monthly', 'quarterly', 'half-yearly', 'yearly').")
    duration_months: int = Field(..., description="Duration in months.")
    interest_amount: str = Field(..., description="Calculated interest formatted to 2 decimal places.")
    total_repayment: str = Field(..., description="Total repayment amount formatted to 2 decimal places.")
    status: str = Field(..., description="Loan status: 'active' or 'repaid'.")
    repaid_at: Optional[str] = Field(None, description="ISO timestamp when fully repaid, if applicable.")
    created_at: str = Field(..., description="ISO timestamp of record creation.")


class CompoundBorrowedRecordsSummary(BaseModel):
    """Aggregate response containing summary statistics and compound borrowed records list."""

    total_outstanding: str = Field(
        ...,
        description="Sum of total_repayment for active compound borrowed records only.",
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
    records: List[CompoundBorrowedRecordResponse] = Field(
        default_factory=list,
        description="List of compound borrowed records ordered from newest to oldest.",
    )
