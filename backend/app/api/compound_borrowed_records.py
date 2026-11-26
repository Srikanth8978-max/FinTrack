"""API Router for Compound Interest Borrowed Records."""

from typing import Dict, Any
from fastapi import APIRouter, Depends, status
from app.core.security import get_current_user
from app.schemas.compound_borrowed_record import (
    CompoundBorrowedRecordCreate,
    CompoundBorrowedRecordResponse,
    CompoundBorrowedRecordsSummary,
)
from app.services.compound_borrowed_records_service import compound_borrowed_service

router = APIRouter(prefix="/api/compound-interest/borrowed-records", tags=["Compound Interest Borrowed Records"])


@router.post(
    "",
    response_model=CompoundBorrowedRecordResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Save a compound interest borrowed loan record",
    description="Calculates authoritative amounts on the backend and permanently stores the compound borrowed record.",
)
async def create_compound_borrowed_record(
    payload: CompoundBorrowedRecordCreate,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> CompoundBorrowedRecordResponse:
    user_id = current_user["id"]
    token = current_user["token"]
    record = compound_borrowed_service.create_record(
        payload=payload,
        user_id=user_id,
        access_token=token,
    )
    return CompoundBorrowedRecordResponse(**record)


@router.get(
    "",
    response_model=CompoundBorrowedRecordsSummary,
    status_code=status.HTTP_200_OK,
    summary="List authenticated user's compound borrowed records",
    description="Retrieves all active and repaid compound borrowed records and computes total outstanding amount.",
)
async def list_compound_borrowed_records(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> CompoundBorrowedRecordsSummary:
    user_id = current_user["id"]
    token = current_user["token"]
    summary = compound_borrowed_service.get_user_records_summary(
        user_id=user_id,
        access_token=token,
    )
    return CompoundBorrowedRecordsSummary(**summary)


@router.patch(
    "/{record_id}/repay",
    response_model=CompoundBorrowedRecordResponse,
    status_code=status.HTTP_200_OK,
    summary="Mark compound loan as repaid",
    description="Marks an active compound loan as fully repaid and sets the repayment timestamp.",
)
async def mark_compound_loan_as_repaid(
    record_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> CompoundBorrowedRecordResponse:
    user_id = current_user["id"]
    token = current_user["token"]
    updated_record = compound_borrowed_service.mark_record_repaid(
        record_id=record_id,
        user_id=user_id,
        access_token=token,
    )
    return CompoundBorrowedRecordResponse(**updated_record)


@router.delete(
    "/{record_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a compound borrowed record permanently",
    description="Permanently deletes the specified compound borrowed loan record belonging to the authenticated user.",
)
async def delete_compound_borrowed_record(
    record_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    user_id = current_user["id"]
    token = current_user["token"]
    result = compound_borrowed_service.delete_record(
        record_id=record_id,
        user_id=user_id,
        access_token=token,
    )
    return result
