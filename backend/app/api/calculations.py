"""Calculation API router."""

from fastapi import APIRouter, HTTPException, status
from app.schemas.calculation import (
    SimpleInterestRequest,
    SimpleInterestResponse,
    CompoundInterestRequest,
    CompoundInterestResponse,
)
from app.schemas.emi import (
    EmiCalculationRequest,
    EmiCalculationResponse,
)
from app.services.calculation_service import (
    calculate_simple_interest,
    calculate_compound_interest,
    calculate_emi_schedule,
)

router = APIRouter(prefix="/api/calculations", tags=["Calculations"])


@router.post(
    "/simple-interest",
    response_model=SimpleInterestResponse,
    status_code=status.HTTP_200_OK,
    summary="Calculate Simple Interest",
    description="Calculates simple interest and total repayment based on principal, rate, period, and duration.",
)
async def compute_simple_interest(payload: SimpleInterestRequest) -> SimpleInterestResponse:
    try:
        result = calculate_simple_interest(
            principal=payload.principal,
            rate=payload.rate,
            rate_period=payload.rate_period.value,
            duration_months=payload.duration_months,
        )
        return SimpleInterestResponse(**result)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(e),
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while calculating interest.",
        )


@router.post(
    "/compound-interest",
    response_model=CompoundInterestResponse,
    status_code=status.HTTP_200_OK,
    summary="Calculate Compound Interest",
    description="Calculates compound interest and total repayment based on principal, annual rate, compounding frequency, and duration.",
)
async def compute_compound_interest(payload: CompoundInterestRequest) -> CompoundInterestResponse:
    try:
        result = calculate_compound_interest(
            principal=payload.principal,
            rate=payload.rate,
            compounding_frequency=payload.compounding_frequency.value,
            duration_months=payload.duration_months,
        )
        return CompoundInterestResponse(**result)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(e),
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while calculating compound interest.",
        )


@router.post(
    "/emi",
    response_model=EmiCalculationResponse,
    status_code=status.HTTP_200_OK,
    summary="Calculate Reducing Balance EMI",
    description="Calculates reducing-balance EMI, full month-by-month payment schedule, and total interest.",
)
async def compute_emi(payload: EmiCalculationRequest) -> EmiCalculationResponse:
    try:
        result = calculate_emi_schedule(
            loan_purpose=payload.loan_purpose,
            start_date=payload.start_date,
            end_date=payload.end_date,
            principal=payload.principal,
            interest_rate=payload.interest_rate,
            rate_period=payload.rate_period.value,
        )
        return EmiCalculationResponse(**result)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(e),
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while calculating EMI schedule.",
        )
