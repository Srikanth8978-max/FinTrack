"""API Router for EMI Loans and Installment Amortization Management."""

from typing import Dict, Any
from fastapi import APIRouter, Depends, status
from app.core.security import get_current_user
from app.schemas.emi import (
    EmiLoanCreateRequest,
    EmiLoanResponse,
    EmiLoansSummaryResponse,
)
from app.services.emi_service import emi_service

router = APIRouter(prefix="/api/emi-loans", tags=["EMI Loans"])


@router.post(
    "",
    response_model=EmiLoanResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Save EMI loan and full payment schedule",
    description="Recalculates authoritative schedule on the backend and atomically stores loan and all instalment records.",
)
async def create_emi_loan(
    payload: EmiLoanCreateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> EmiLoanResponse:
    user_id = current_user["id"]
    token = current_user["token"]
    loan = emi_service.create_loan(
        payload=payload,
        user_id=user_id,
        access_token=token,
    )
    return EmiLoanResponse(**loan)


@router.get(
    "",
    response_model=EmiLoansSummaryResponse,
    status_code=status.HTTP_200_OK,
    summary="List authenticated user's EMI loans",
    description="Retrieves all active and completed EMI loans, computing remaining scheduled payments and estimated outstanding principal.",
)
async def list_emi_loans(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> EmiLoansSummaryResponse:
    user_id = current_user["id"]
    token = current_user["token"]
    summary = emi_service.get_user_loans_summary(
        user_id=user_id,
        access_token=token,
    )
    return EmiLoansSummaryResponse(**summary)


@router.get(
    "/{loan_id}",
    response_model=EmiLoanResponse,
    status_code=status.HTTP_200_OK,
    summary="Get single EMI loan details with full payment schedule",
    description="Fetches an EMI loan and all its month-by-month instalment records, verifying ownership.",
)
async def get_emi_loan(
    loan_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> EmiLoanResponse:
    user_id = current_user["id"]
    token = current_user["token"]
    loan = emi_service.get_loan_detail(
        loan_id=loan_id,
        user_id=user_id,
        access_token=token,
    )
    return EmiLoanResponse(**loan)


@router.patch(
    "/{loan_id}/installments/{installment_id}/pay",
    response_model=EmiLoanResponse,
    status_code=status.HTTP_200_OK,
    summary="Mark EMI instalment as paid",
    description="Marks the earliest unpaid instalment as paid. Rejects if earlier instalments are unpaid.",
)
async def mark_installment_as_paid(
    loan_id: str,
    installment_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> EmiLoanResponse:
    user_id = current_user["id"]
    token = current_user["token"]
    updated_loan = emi_service.mark_installment_paid(
        loan_id=loan_id,
        installment_id=installment_id,
        user_id=user_id,
        access_token=token,
    )
    return EmiLoanResponse(**updated_loan)


@router.patch(
    "/{loan_id}/installments/{installment_id}/undo-payment",
    response_model=EmiLoanResponse,
    status_code=status.HTTP_200_OK,
    summary="Undo EMI instalment payment",
    description="Undoes the most recently paid instalment. Rejects if subsequent instalments are paid.",
)
async def undo_installment_payment(
    loan_id: str,
    installment_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> EmiLoanResponse:
    user_id = current_user["id"]
    token = current_user["token"]
    updated_loan = emi_service.undo_installment_payment(
        loan_id=loan_id,
        installment_id=installment_id,
        user_id=user_id,
        access_token=token,
    )
    return EmiLoanResponse(**updated_loan)
