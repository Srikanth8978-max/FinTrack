"""Pydantic schemas for EMI calculations and EMI loan management."""

from datetime import date
from decimal import Decimal
from typing import List, Optional
from pydantic import BaseModel, Field, field_validator
from app.schemas.calculation import RatePeriod


class EmiCalculationRequest(BaseModel):
    loan_purpose: str = Field(
        ...,
        min_length=1,
        max_length=100,
        description="Purpose of the loan (e.g., Car Loan, Home Loan, Personal Loan).",
        json_schema_extra={"example": "Car Loan"},
    )
    start_date: date = Field(
        ...,
        description="Loan start date in YYYY-MM-DD format.",
        json_schema_extra={"example": "2025-05-12"},
    )
    end_date: date = Field(
        ...,
        description="Loan end date in YYYY-MM-DD format (must be an exact whole number of calendar months).",
        json_schema_extra={"example": "2027-05-12"},
    )
    principal: Decimal = Field(
        ...,
        gt=0,
        description="Actual loan amount borrowed, must be greater than zero.",
        json_schema_extra={"example": "500000"},
    )
    interest_rate: Decimal = Field(
        ...,
        ge=0,
        description="Interest rate percentage, must be non-negative.",
        json_schema_extra={"example": "12"},
    )
    rate_period: RatePeriod = Field(
        ...,
        description="Interest calculation period: 'monthly' or 'annual'.",
        json_schema_extra={"example": "annual"},
    )

    @field_validator("loan_purpose")
    @classmethod
    def validate_purpose(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Loan purpose cannot be empty.")
        return stripped

    @field_validator("principal")
    @classmethod
    def validate_principal(cls, v: Decimal) -> Decimal:
        if v.is_nan() or v.is_infinite():
            raise ValueError("Principal must be a finite numeric value.")
        if v <= 0:
            raise ValueError("Principal amount must be greater than zero.")
        if v > Decimal("1000000000000"):
            raise ValueError("Principal amount exceeds maximum allowable limit.")
        return v

    @field_validator("interest_rate")
    @classmethod
    def validate_rate(cls, v: Decimal) -> Decimal:
        if v.is_nan() or v.is_infinite():
            raise ValueError("Interest rate must be a finite numeric value.")
        if v < 0:
            raise ValueError("Interest rate cannot be negative.")
        if v > Decimal("1000"):
            raise ValueError("Interest rate exceeds maximum allowable percentage (1000%).")
        return v


class EmiScheduleEntry(BaseModel):
    id: Optional[str] = Field(None, description="Unique UUID for saved instalment rows.")
    loan_id: Optional[str] = Field(None, description="Parent loan UUID.")
    instalment_number: int = Field(..., description="1-indexed instalment order number.")
    due_date: str = Field(..., description="Instalment due date in YYYY-MM-DD format.")
    opening_principal: str = Field(..., description="Opening principal balance before this instalment.")
    emi_amount: str = Field(..., description="Scheduled EMI instalment payment amount.")
    interest_component: str = Field(..., description="Interest component for this month.")
    principal_component: str = Field(..., description="Principal component reducing the loan balance.")
    closing_principal: str = Field(..., description="Remaining principal balance after this payment.")
    is_paid: bool = Field(False, description="Whether this instalment has been marked as paid.")
    paid_at: Optional[str] = Field(None, description="ISO timestamp when this instalment was marked paid.")


class EmiCalculationResponse(BaseModel):
    loan_purpose: str
    start_date: str
    end_date: str
    principal: str
    interest_rate: str
    rate_period: str
    duration_months: int
    monthly_emi: str
    total_interest: str
    total_repayment: str
    payment_schedule: List[EmiScheduleEntry]


class EmiLoanCreateRequest(EmiCalculationRequest):
    """Schema for persisting an EMI loan and its complete schedule."""
    pass


class EmiLoanResponse(BaseModel):
    id: str
    user_id: str
    loan_purpose: str
    principal: str
    interest_rate: str
    rate_period: str
    start_date: str
    end_date: str
    duration_months: int
    monthly_emi: str
    total_interest: str
    total_repayment: str
    status: str
    created_at: str
    total_instalments: int
    paid_instalments: int
    pending_instalments: int
    remaining_scheduled_payments: str
    estimated_outstanding_principal: str
    next_unpaid_due_date: Optional[str] = None
    progress_percentage: float = 0.0
    installments: Optional[List[EmiScheduleEntry]] = None


class EmiLoansSummaryResponse(BaseModel):
    active_loans_count: int
    completed_loans_count: int
    total_remaining_scheduled_payments: str
    total_estimated_outstanding_principal: str
    next_upcoming_emi_date: Optional[str] = None
    loans: List[EmiLoanResponse]
