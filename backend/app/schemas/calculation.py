"""Calculation request and response schemas."""

from enum import Enum
from decimal import Decimal
from pydantic import BaseModel, Field, field_validator


class RatePeriod(str, Enum):
    MONTHLY = "monthly"
    ANNUAL = "annual"


class CompoundingFrequency(str, Enum):
    MONTHLY = "monthly"
    QUARTERLY = "quarterly"
    HALF_YEARLY = "half-yearly"
    YEARLY = "yearly"


class SimpleInterestRequest(BaseModel):
    principal: Decimal = Field(
        ...,
        gt=0,
        description="Principal loan amount borrowed, must be greater than zero.",
        json_schema_extra={"example": "50000"},
    )
    rate: Decimal = Field(
        ...,
        ge=0,
        description="Interest rate percentage, must be non-negative.",
        json_schema_extra={"example": "2"},
    )
    rate_period: RatePeriod = Field(
        ...,
        description="Interest calculation period: 'monthly' or 'annual'.",
        json_schema_extra={"example": "monthly"},
    )
    duration_months: int = Field(
        ...,
        gt=0,
        le=1200,
        description="Loan duration in months, must be a positive integer.",
        json_schema_extra={"example": 6},
    )

    @field_validator("principal")
    @classmethod
    def validate_principal(cls, v: Decimal) -> Decimal:
        if v.is_nan() or v.is_infinite():
            raise ValueError("Principal must be a finite numeric value.")
        if v <= 0:
            raise ValueError("Principal must be greater than zero.")
        if v > Decimal("1000000000000"):  # 1 Trillion safety ceiling
            raise ValueError("Principal exceeds maximum allowable value.")
        return v

    @field_validator("rate")
    @classmethod
    def validate_rate(cls, v: Decimal) -> Decimal:
        if v.is_nan() or v.is_infinite():
            raise ValueError("Rate must be a finite numeric value.")
        if v < 0:
            raise ValueError("Rate cannot be negative.")
        if v > Decimal("10000"):  # 10,000% safety ceiling
            raise ValueError("Interest rate exceeds maximum realistic percentage.")
        return v


class SimpleInterestResponse(BaseModel):
    principal: str = Field(..., description="Principal amount formatted to 2 decimal places.")
    rate: str = Field(..., description="Interest rate percentage.")
    rate_period: str = Field(..., description="Interest period ('monthly' or 'annual').")
    duration_months: int = Field(..., description="Loan duration in months.")
    interest: str = Field(..., description="Calculated simple interest rounded to 2 decimal places.")
    total_repayment: str = Field(..., description="Total repayment amount rounded to 2 decimal places.")


class CompoundInterestRequest(BaseModel):
    principal: Decimal = Field(
        ...,
        gt=0,
        description="Principal loan amount borrowed (> 0).",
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

    @field_validator("principal")
    @classmethod
    def validate_principal(cls, v: Decimal) -> Decimal:
        if v.is_nan() or v.is_infinite():
            raise ValueError("Principal must be a finite numeric value.")
        if v <= 0:
            raise ValueError("Principal must be greater than zero.")
        if v > Decimal("1000000000000"):
            raise ValueError("Principal exceeds maximum allowable value.")
        return v

    @field_validator("rate")
    @classmethod
    def validate_rate(cls, v: Decimal) -> Decimal:
        if v.is_nan() or v.is_infinite():
            raise ValueError("Rate must be a finite numeric value.")
        if v < 0:
            raise ValueError("Rate cannot be negative.")
        if v > Decimal("10000"):
            raise ValueError("Interest rate exceeds maximum realistic percentage.")
        return v


class CompoundInterestResponse(BaseModel):
    principal: str = Field(..., description="Principal amount formatted to 2 decimal places.")
    rate: str = Field(..., description="Annual interest rate percentage.")
    compounding_frequency: str = Field(..., description="Compounding frequency.")
    duration_months: int = Field(..., description="Loan duration in months.")
    interest: str = Field(..., description="Calculated compound interest rounded to 2 decimal places.")
    total_repayment: str = Field(..., description="Total repayment amount rounded to 2 decimal places.")
